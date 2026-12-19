from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Prefetch, Q
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.exceptions import ValidationError

from apps.accounts.models import User
from apps.chat.utils import blocked_user_ids

from .models import Follow, Post, PostComment, PostLike, SocialNotification
from .serializers import CreateCommentSerializer, CreatePostSerializer, FollowUserSerializer, PostCommentSerializer, PostSerializer, SocialNotificationSerializer


PAGE_SIZE = 24


def notify_user(user_id):
    layer = get_channel_layer()
    if layer:
        try:
            async_to_sync(layer.group_send)(f"chat_inbox_{user_id}", {"type": "inbox.social_changed"})
        except Exception:
            # The persisted notification is still available on the next refresh.
            pass


def requested_offset(request):
    try:
        return max(0, min(int(request.query_params.get("offset", 0)), 10000))
    except (TypeError, ValueError) as exc:
        raise ValidationError({"offset": "请输入有效的分页位置。"}) from exc


def ensure_visible(request, user):
    if user.pk in blocked_user_ids(request.user.pk):
        from rest_framework.exceptions import NotFound

        raise NotFound()


def post_queryset(user):
    return (
        Post.objects.select_related("author", "author__profile")
        .annotate(like_count=Count("likes", distinct=True), comment_count=Count("comments", distinct=True))
        .prefetch_related(Prefetch("likes", queryset=PostLike.objects.filter(user=user)), "images")
    )


class PostListCreateAPIView(APIView):
    permission_classes = (permissions.IsAuthenticated,)
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get(self, request):
        mode = request.query_params.get("feed", "home")
        if mode not in {"home", "discover"}:
            raise ValidationError({"feed": "请选择有效的动态列表。"})
        offset = requested_offset(request)
        hidden_ids = blocked_user_ids(request.user.pk)
        followed_ids = Follow.objects.filter(follower=request.user).values_list("following_id", flat=True)
        posts = post_queryset(request.user).filter(author__is_active=True, author__is_deleted=False).exclude(author_id__in=hidden_ids)
        if mode == "home":
            posts = posts.filter(Q(author=request.user) | Q(author_id__in=followed_ids))
        elif mode == "discover":
            posts = posts.exclude(author=request.user).exclude(author_id__in=followed_ids)
        page = list(posts.order_by("-created_at", "-id")[offset:offset + PAGE_SIZE + 1])
        has_more = len(page) > PAGE_SIZE
        results = page[:PAGE_SIZE]
        return Response({"results": PostSerializer(results, many=True, context={"request": request}).data, "next_offset": offset + len(results), "has_more": has_more})

    def post(self, request):
        serializer = CreatePostSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        post = serializer.save()
        post = post_queryset(request.user).get(pk=post.pk)
        return Response(PostSerializer(post, context={"request": request}).data, status=status.HTTP_201_CREATED)


class PostDetailAPIView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request, pk):
        post = get_object_or_404(post_queryset(request.user), pk=pk, author__is_active=True, author__is_deleted=False)
        ensure_visible(request, post.author)
        return Response(PostSerializer(post, context={"request": request}).data)

    def delete(self, request, pk):
        post = get_object_or_404(Post, pk=pk)
        ensure_visible(request, post.author)
        if post.author_id != request.user.id:
            return Response({"detail": "只能删除自己的动态。"}, status=status.HTTP_403_FORBIDDEN)
        delete_post(post)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PostLikeAPIView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request, pk):
        post = get_object_or_404(Post, pk=pk)
        ensure_visible(request, post.author)
        with transaction.atomic():
            like, created = PostLike.objects.get_or_create(post=post, user=request.user)
            if not created:
                like.delete()
        updated = post_queryset(request.user).get(pk=post.pk)
        return Response(PostSerializer(updated, context={"request": request}).data)


class PostCommentsAPIView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request, pk):
        post = get_object_or_404(Post, pk=pk)
        ensure_visible(request, post.author)
        offset = requested_offset(request)
        comments = post.comments.exclude(author_id__in=blocked_user_ids(request.user.pk)).select_related("author", "author__profile")[offset:offset + 50]
        return Response({"results": PostCommentSerializer(comments, many=True, context={"request": request}).data})

    def post(self, request, pk):
        post = get_object_or_404(Post, pk=pk)
        ensure_visible(request, post.author)
        serializer = CreateCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            comment = serializer.save(post=post, author=request.user)
            if post.author_id != request.user.id:
                SocialNotification.objects.create(recipient=post.author, actor=request.user, kind="comment", comment=comment)
                transaction.on_commit(lambda: notify_user(post.author_id))
        return Response(PostCommentSerializer(comment, context={"request": request}).data, status=status.HTTP_201_CREATED)


class ProfileAPIView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request, pk):
        profile_user = get_object_or_404(User.objects.select_related("profile"), pk=pk, is_active=True, is_deleted=False)
        ensure_visible(request, profile_user)
        return Response({
            "user": FollowUserSerializer(profile_user, context={"request": request}).data,
            "post_count": Post.objects.filter(author=profile_user).count(),
            "follower_count": Follow.objects.filter(following=profile_user).count(),
            "following_count": Follow.objects.filter(follower=profile_user).count(),
        })


class FollowAPIView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request, pk):
        target = get_object_or_404(User, pk=pk, is_active=True, is_deleted=False)
        ensure_visible(request, target)
        if target.pk == request.user.pk:
            return Response({"detail": "不能关注自己。"}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            desired = request.data.get("following")
            follow, created = Follow.objects.get_or_create(follower=request.user, following=target) if desired is not False else (None, False)
            if desired is False or (desired is None and not created):
                Follow.objects.filter(follower=request.user, following=target).delete()
                SocialNotification.objects.filter(recipient=target, actor=request.user, kind="follow").delete()
                following = False
            else:
                following = True
                if created:
                    SocialNotification.objects.create(recipient=target, actor=request.user, kind="follow")
            transaction.on_commit(lambda: notify_user(target.pk))
        return Response({"is_following": following})


class ProfilePostsAPIView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request, pk):
        profile_user = get_object_or_404(User, pk=pk, is_active=True, is_deleted=False)
        ensure_visible(request, profile_user)
        offset = requested_offset(request)
        page = list(post_queryset(request.user).filter(author=profile_user, author__is_active=True, author__is_deleted=False).order_by("-created_at", "-id")[offset:offset + PAGE_SIZE + 1])
        has_more = len(page) > PAGE_SIZE
        results = page[:PAGE_SIZE]
        return Response({"results": PostSerializer(results, many=True, context={"request": request}).data, "next_offset": offset + len(results), "has_more": has_more})


class ProfileConnectionsAPIView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def get(self, request, pk, kind):
        profile_user = get_object_or_404(User, pk=pk, is_active=True, is_deleted=False)
        ensure_visible(request, profile_user)
        if kind not in {"followers", "following"}:
            from rest_framework.exceptions import NotFound

            raise NotFound()
        offset = requested_offset(request)
        relation = {"social_following__following": profile_user} if kind == "followers" else {"social_followers__follower": profile_user}
        people = visible_people(request).filter(**relation).order_by("profile__display_name", "id")
        return people_page(request, people, offset)


def visible_people(request):
    return (User.objects.filter(is_active=True, is_deleted=False)
            .exclude(id__in=blocked_user_ids(request.user.pk)).select_related("profile")
            .annotate(is_following=Exists(Follow.objects.filter(follower=request.user, following=OuterRef("pk")))))


def people_page(request, people, offset):
    page = list(people[offset:offset + 51])
    results = page[:50]
    return Response({"results": FollowUserSerializer(results, many=True, context={"request": request}).data,
                     "next_offset": offset + len(results), "has_more": len(page) > 50})


class PeopleAPIView(APIView):
    def get(self, request):
        people = visible_people(request).exclude(pk=request.user.pk)
        query = request.query_params.get("q", "").strip()[:100]
        if query:
            people = people.filter(profile__display_name__icontains=query)
        return people_page(request, people.order_by("profile__display_name", "id"), requested_offset(request))


class NotificationsAPIView(APIView):
    def get_queryset(self, request):
        return SocialNotification.objects.filter(recipient=request.user, actor__is_active=True, actor__is_deleted=False).exclude(actor_id__in=blocked_user_ids(request.user.pk))

    def get(self, request):
        queryset = self.get_queryset(request)
        unread = queryset.filter(is_read=False).count()
        offset = requested_offset(request)
        page = list(queryset.select_related("actor", "actor__profile", "comment")[offset:offset + 51])
        results = page[:50]
        return Response({"results": SocialNotificationSerializer(results, many=True, context={"request": request}).data,
                         "unread": unread, "has_more": len(page) > 50, "next_offset": offset + len(results)})

    def post(self, request):
        ids = request.data.get("ids", [])
        if not isinstance(ids, list) or len(ids) > 50 or any(not isinstance(pk, int) for pk in ids):
            raise ValidationError({"ids": "通知 ID 无效。"})
        self.get_queryset(request).filter(pk__in=ids).update(is_read=True)
        return Response({"unread": self.get_queryset(request).filter(is_read=False).count()})


def delete_post(post):
    files = {field.name: field for image in post.images.all() for field in (image.image, image.thumbnail) if field}
    if post.image:
        files[post.image.name] = post.image
    post.delete()
    for field in files.values():
        field.delete(save=False)

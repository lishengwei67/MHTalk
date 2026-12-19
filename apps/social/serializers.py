from django.core.files.base import ContentFile
from django.db import transaction
from rest_framework import serializers

from apps.accounts.serializers import UserSerializer
from apps.chat.media import IMAGE, validate_upload
from apps.chat.thumbnails import _webp_from_image_bytes

from .models import Follow, Post, PostComment, PostImage, SocialNotification


class SocialUserSerializer(UserSerializer):
    class Meta(UserSerializer.Meta):
        fields = ("id", "profile")
        read_only_fields = fields


class FollowUserSerializer(SocialUserSerializer):
    is_following = serializers.SerializerMethodField()

    class Meta(SocialUserSerializer.Meta):
        fields = SocialUserSerializer.Meta.fields + ("is_following",)

    def get_is_following(self, obj):
        return getattr(obj, "is_following", None) if hasattr(obj, "is_following") else Follow.objects.filter(follower=self.context["request"].user, following=obj).exists()


class PostCommentSerializer(serializers.ModelSerializer):
    author = SocialUserSerializer(read_only=True)

    class Meta:
        model = PostComment
        fields = ("id", "author", "content", "created_at")
        read_only_fields = fields


class PostImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = PostImage
        fields = ("id", "image", "thumbnail")
        read_only_fields = fields


class PostSerializer(serializers.ModelSerializer):
    author = SocialUserSerializer(read_only=True)
    images = PostImageSerializer(many=True, read_only=True)
    like_count = serializers.IntegerField(read_only=True)
    comment_count = serializers.IntegerField(read_only=True)
    liked = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = ("id", "author", "content", "image", "images", "created_at", "like_count", "comment_count", "liked")
        read_only_fields = fields

    def get_liked(self, obj):
        return any(like.user_id == self.context["request"].user.id for like in obj.likes.all())


class CreatePostSerializer(serializers.ModelSerializer):
    MAX_IMAGE_BYTES = 15 * 1024 * 1024
    MAX_IMAGES = 9
    images = serializers.ListField(child=serializers.ImageField(), required=False, max_length=MAX_IMAGES, write_only=True)

    class Meta:
        model = Post
        fields = ("content", "image", "images")

    def to_internal_value(self, data):
        # Browser multipart submissions use a repeated images field.
        if hasattr(data, "getlist"):
            data = {key: data.get(key) for key in data.keys() if key != "images"} | {"images": data.getlist("images")}
        return super().to_internal_value(data)

    def validate_content(self, value):
        return (value or "").strip()

    def validate(self, attrs):
        uploads = attrs.pop("images", [])
        legacy = attrs.pop("image", None)
        if legacy:
            uploads.insert(0, legacy)
        if len(uploads) > self.MAX_IMAGES:
            raise serializers.ValidationError("最多添加 9 张图片。")
        if not attrs.get("content") and not uploads:
            raise serializers.ValidationError("请添加文字或图片后再发布。")
        previews = []
        for upload in uploads:
            if upload.size > self.MAX_IMAGE_BYTES:
                raise serializers.ValidationError({"images": "每张图片不能超过 15 MB。"})
            try:
                validate_upload(upload, IMAGE)
                upload.seek(0)
                previews.append(_webp_from_image_bytes(upload.read()))
                upload.seek(0)
            except Exception as exc:
                raise serializers.ValidationError({"images": "请上传有效的图片文件。"}) from exc
        attrs["uploads"] = list(zip(uploads, previews))
        return attrs

    def create(self, validated_data):
        uploads = validated_data.pop("uploads")
        saved_files = []
        try:
            with transaction.atomic():
                post = Post.objects.create(author=self.context["request"].user, **validated_data)
                for position, (upload, preview) in enumerate(uploads):
                    attachment = PostImage(post=post, position=position)
                    attachment.image.save(upload.name, upload, save=False)
                    saved_files.append(attachment.image)
                    attachment.thumbnail.save("thumb.webp", ContentFile(preview), save=False)
                    saved_files.append(attachment.thumbnail)
                    attachment.save()
            return post
        except Exception:
            for field in saved_files:
                field.delete(save=False)
            raise


class CreateCommentSerializer(serializers.ModelSerializer):
    class Meta:
        model = PostComment
        fields = ("content",)

    def validate_content(self, value):
        value = (value or "").strip()
        if not value:
            raise serializers.ValidationError("评论内容不能为空。")
        return value


class SocialNotificationSerializer(serializers.ModelSerializer):
    actor = SocialUserSerializer(read_only=True)
    content = serializers.CharField(source="comment.content", default="")
    post_id = serializers.IntegerField(source="comment.post_id", default=None)

    class Meta:
        model = SocialNotification
        fields = ("id", "actor", "kind", "content", "post_id", "is_read", "created_at")

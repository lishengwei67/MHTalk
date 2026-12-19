import io
import tempfile

from django.test import TestCase, override_settings
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from apps.accounts.models import User
from .models import Post, PostImage, SocialNotification


class SocialFeatureTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(phone_number="+8613800000121", password="StrongPass123!")
        self.visitor = User.objects.create_user(phone_number="+8613800000122", password="StrongPass123!")
        self.client = APIClient()
        self.client.force_authenticate(self.owner)

    def image(self, name):
        data = io.BytesIO()
        Image.new("RGB", (1000, 650), "red").save(data, "PNG")
        return SimpleUploadedFile(name, data.getvalue(), content_type="image/png")

    def test_post_album_keeps_original_and_generates_thumbnail(self):
        with tempfile.TemporaryDirectory() as root, override_settings(MEDIA_ROOT=root):
            response = self.client.post("/api/social/posts/", {"content": "album", "images": [self.image("a.png"), self.image("b.png")]}, format="multipart")
            self.assertEqual(response.status_code, 201, response.data)
            self.assertEqual(len(response.data["images"]), 2)
            for item in PostImage.objects.filter(post_id=response.data["id"]):
                with Image.open(item.image) as original, Image.open(item.thumbnail) as thumb:
                    self.assertEqual(original.size, (1000, 650))
                    self.assertLessEqual(max(thumb.size), 480)
            self.assertEqual(self.client.delete(f'/api/social/posts/{response.data["id"]}/').status_code, 204)
            self.assertFalse(PostImage.objects.exists())

    def test_follow_and_comment_notifications_and_lists(self):
        post = Post.objects.create(author=self.owner, content="Hello")
        self.client.force_authenticate(self.visitor)
        response = self.client.post(f"/api/social/users/{self.owner.pk}/follow/", {"following": True}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["is_following"])
        self.client.post(f"/api/social/users/{self.owner.pk}/follow/", {"following": True}, format="json")
        self.assertEqual(SocialNotification.objects.filter(kind="follow").count(), 1)
        self.assertEqual(self.client.post(f"/api/social/posts/{post.pk}/comments/", {"content": "Nice!"}, format="json").status_code, 201)
        self.client.force_authenticate(self.owner)
        profile = self.client.get(f"/api/social/users/{self.owner.pk}/").data
        self.assertEqual(profile["follower_count"], 1)
        self.assertEqual(self.client.get(f"/api/social/users/{self.owner.pk}/followers/").data["results"][0]["id"], self.visitor.pk)
        notifications = self.client.get("/api/social/notifications/").data
        self.assertEqual(notifications["unread"], 2)
        self.assertEqual({item["kind"] for item in notifications["results"]}, {"follow", "comment"})
        self.assertEqual(self.client.post("/api/social/notifications/", {"ids": [item["id"] for item in notifications["results"]]}, format="json").data["unread"], 0)

    def test_profile_edit_and_private_birth_date(self):
        response = self.client.patch("/api/accounts/profile/update/", {"display_name": "小明", "city": "上海", "gender": "male", "birth_date": "2000-01-01", "about": "你好"}, format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["user"]["profile"]["birth_date"], "2000-01-01")
        self.client.force_authenticate(self.visitor)
        profile = self.client.get(f"/api/social/users/{self.owner.pk}/").data["user"]
        self.assertEqual(profile["profile"]["city"], "上海")
        self.assertNotIn("birth_date", profile["profile"])
        self.assertNotIn("phone_number", profile)

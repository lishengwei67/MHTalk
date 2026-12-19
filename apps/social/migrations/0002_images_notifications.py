import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models
from apps.chat.upload_paths import UniquePath


def copy_existing_images(apps, schema_editor):
    Post = apps.get_model("social", "Post")
    PostImage = apps.get_model("social", "PostImage")
    for post in Post.objects.exclude(image="").exclude(image__isnull=True).iterator():
        attachment = PostImage(post_id=post.pk, image=post.image.name, position=0)
        try:
            from django.core.files.base import ContentFile
            from apps.chat.thumbnails import make_thumbnail

            preview = make_thumbnail(attachment.image, "image/jpeg")
            if preview:
                attachment.thumbnail.save("thumb.webp", ContentFile(preview), save=False)
        except (OSError, ValueError):
            # Missing legacy uploads must not prevent the migration.
            pass
        attachment.save()


class Migration(migrations.Migration):
    dependencies = [("social", "0001_initial"), ("accounts", "0011_social_profile_fields")]

    operations = [
        migrations.CreateModel(name="PostImage", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("image", models.ImageField(upload_to=UniquePath("posts"))),
            ("thumbnail", models.ImageField(blank=True, default="", upload_to=UniquePath("posts/thumbs"))),
            ("position", models.PositiveSmallIntegerField(default=0)),
            ("post", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="images", to="social.post")),
        ], options={"ordering": ("position", "id")}),
        migrations.CreateModel(name="SocialNotification", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("kind", models.CharField(choices=[("follow", "关注"), ("comment", "评论")], max_length=10)),
            ("is_read", models.BooleanField(default=False)),
            ("created_at", models.DateTimeField(auto_now_add=True)),
            ("actor", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="sent_social_notifications", to=settings.AUTH_USER_MODEL)),
            ("recipient", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="social_notifications", to=settings.AUTH_USER_MODEL)),
            ("comment", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, to="social.postcomment")),
        ], options={"ordering": ("-created_at", "-id"), "indexes": [models.Index(fields=["recipient", "is_read", "-created_at"], name="social_notice_recipient_idx")]}),
        migrations.RunPython(copy_existing_images, migrations.RunPython.noop),
    ]

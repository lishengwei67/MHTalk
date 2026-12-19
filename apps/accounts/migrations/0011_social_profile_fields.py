from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0010_media_paths_thumbnails")]

    operations = [
        migrations.AddField(model_name="profile", name="gender", field=models.CharField(blank=True, choices=[("", "未设置"), ("male", "男"), ("female", "女")], default="", max_length=10)),
        migrations.AddField(model_name="profile", name="birth_date", field=models.DateField(blank=True, null=True)),
        migrations.AddField(model_name="profile", name="city", field=models.CharField(blank=True, default="", max_length=100)),
    ]

from django.db import migrations, models


def normalize_gender(apps, schema_editor):
    Profile = apps.get_model("accounts", "Profile")
    Profile.objects.exclude(gender__in=("", "male", "female")).update(gender="")


class Migration(migrations.Migration):
    dependencies = [("accounts", "0011_social_profile_fields")]

    operations = [
        migrations.RunPython(normalize_gender, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="profile",
            name="gender",
            field=models.CharField(blank=True, choices=[("", "未设置"), ("male", "男"), ("female", "女")], default="", max_length=10),
        ),
    ]

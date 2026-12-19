from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("status", "0006_media_paths_thumbnails"), ("social", "0003_contacts_to_follows")]

    operations = [
        migrations.AlterField(
            model_name="status",
            name="visibility",
            field=models.CharField(
                choices=[("CONTACTS", "My Contacts"), ("EVERYONE", "Everyone"), ("MUTUALS", "Mutual followers"), ("CONTACTS_EXCEPT", "My Contacts Except"), ("ONLY_SHARE_WITH", "Only Share With")],
                default="EVERYONE",
                max_length=25,
            ),
        ),
    ]

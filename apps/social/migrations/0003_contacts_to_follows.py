from django.db import migrations, models


def migrate_saved_contacts(apps, schema_editor):
    Contact = apps.get_model("accounts", "Contact")
    Follow = apps.get_model("social", "Follow")
    rows = Contact.objects.exclude(owner_id=models.F("contact_user_id")).values_list("owner_id", "contact_user_id")
    Follow.objects.bulk_create(
        [Follow(follower_id=owner_id, following_id=person_id) for owner_id, person_id in rows],
        ignore_conflicts=True,
        batch_size=500,
    )


class Migration(migrations.Migration):
    dependencies = [("social", "0002_images_notifications"), ("accounts", "0013_profile_birthday_visibility")]

    operations = [migrations.RunPython(migrate_saved_contacts, migrations.RunPython.noop)]

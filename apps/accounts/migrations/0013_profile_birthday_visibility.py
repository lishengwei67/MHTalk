from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0012_gender_choices")]

    operations = [
        migrations.AddField(
            model_name="profile",
            name="show_birth_date",
            field=models.BooleanField(default=False),
        ),
    ]

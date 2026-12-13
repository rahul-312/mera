"""Exercise the dashboard in Edge using a disposable database and test server."""

import os
import secrets
import subprocess
from pathlib import Path

os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["DEBUG"] = "1"
for key in ("RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "SMTP_HOST"):
    os.environ.pop(key, None)
import django

django.setup()
from django.test import LiveServerTestCase
from django.test.runner import DiscoverRunner
from django.contrib.auth.models import User


class DashboardSmoke(LiveServerTestCase):
    def test_ui(self):
        pwd = secrets.token_urlsafe(24)
        User.objects.create_superuser("owner", "owner@example.com", pwd)
        subprocess.run(
            ["node", "studio-smoke.cjs"],
            cwd=Path(__file__).resolve().parent.parent / "frontend",
            env={**os.environ, "TEST_API": self.live_server_url, "TEST_PASS": pwd},
            check=True,
        )


if __name__ == "__main__":
    raise SystemExit(
        bool(DiscoverRunner(interactive=False).run_tests(["__main__.DashboardSmoke"]))
    )

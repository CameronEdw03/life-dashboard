from sqlalchemy.exc import OperationalError

import main
from database import get_session


def test_healthz(client):
    response = client.get("/healthz")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_readyz_when_database_is_up(client):
    response = client.get("/readyz")
    assert response.status_code == 200
    assert response.json() == {"status": "ready"}


def test_readyz_when_database_is_down(client):
    # A fake session whose connection always fails, like a Postgres outage
    class BrokenSession:
        def connection(self):
            raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    main.app.dependency_overrides[get_session] = lambda: BrokenSession()

    response = client.get("/readyz")
    assert response.status_code == 503
    assert response.json() == {"detail": "Database unavailable"}


def test_healthz_stays_up_when_database_is_down(client):
    # Liveness must not depend on the DB, or an outage would restart every pod
    class BrokenSession:
        def connection(self):
            raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    main.app.dependency_overrides[get_session] = lambda: BrokenSession()

    assert client.get("/healthz").status_code == 200

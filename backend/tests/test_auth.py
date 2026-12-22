"""Аутентификация: регистрация, вход, токен и /api/me (docs/contract.md)."""

import os
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import UserRow
from app.schemas.users import User
from app.security import ACCESS_TOKEN_LIFETIME, create_access_token
from app.seed import DEMO_EMAIL
from app.users import UsersRepository
from tests.conftest import AddUser
from tests.factories import PASSWORD

LOGIN_FAILED = {"detail": "Incorrect email or password"}
BAD_TOKEN = {"detail": "Could not validate credentials"}


def register(client: TestClient, email: str, password: str = PASSWORD) -> Any:
    return client.post(
        "/api/auth/register", json={"email": email, "password": password}
    )


def login(client: TestClient, email: str, password: str = PASSWORD) -> Any:
    # Форма OAuth2, не JSON: email передаётся в поле username.
    return client.post(
        "/api/auth/login", data={"username": email, "password": password}
    )


def me(client: TestClient, token: str) -> Any:
    return client.get("/api/me", headers={"Authorization": f"Bearer {token}"})


def stored_user(db: Session, email: str) -> UserRow:
    user = UsersRepository(db).get_by_email(email)
    assert user is not None
    return user


# ---------- POST /api/auth/register ----------


class TestRegister:
    def test_returns_201_with_id_and_normalized_email_only(
        self, anon_client: TestClient
    ) -> None:
        response = register(anon_client, "  Alice@Example.COM ")

        assert response.status_code == 201
        body = response.json()
        assert set(body) == {"id", "email"}
        assert body["email"] == "alice@example.com"

    def test_stores_only_argon2_hash(
        self, anon_client: TestClient, db: Session
    ) -> None:
        register(anon_client, "alice@example.com")

        user = stored_user(db, "alice@example.com")
        assert user.password_hash is not None
        assert user.password_hash.startswith("$argon2id$")
        assert PASSWORD not in user.password_hash

    def test_password_never_in_response(self, anon_client: TestClient) -> None:
        response = register(anon_client, "alice@example.com")

        assert PASSWORD not in response.text
        assert "argon2" not in response.text

    @pytest.mark.parametrize("again", ["alice@example.com", "ALICE@example.com "])
    def test_same_email_again_gives_409(
        self, anon_client: TestClient, again: str
    ) -> None:
        register(anon_client, "alice@example.com")

        response = register(anon_client, again, password="other-password")

        assert response.status_code == 409
        assert response.json() == {"detail": "Email already registered"}

    def test_demo_email_is_taken(self, anon_client: TestClient) -> None:
        assert register(anon_client, DEMO_EMAIL).status_code == 409

    @pytest.mark.parametrize("password", ["я" * 8, "x" * 128])
    def test_password_of_8_to_128_characters_is_accepted(
        self, anon_client: TestClient, password: str
    ) -> None:
        assert register(anon_client, "alice@example.com", password).status_code == 201

    @pytest.mark.parametrize(
        ("payload", "field"),
        [
            ({"email": "alice@example.com", "password": "x" * 7}, "password"),
            ({"email": "alice@example.com", "password": "x" * 129}, "password"),
            ({"email": "not-an-email", "password": PASSWORD}, "email"),
            ({"password": PASSWORD}, "email"),
            ({"email": "alice@example.com"}, "password"),
        ],
    )
    def test_invalid_data_gives_422_with_field_path(
        self,
        anon_client: TestClient,
        db: Session,
        payload: dict[str, str],
        field: str,
    ) -> None:
        response = anon_client.post("/api/auth/register", json=payload)

        assert response.status_code == 422
        assert [error["loc"] for error in response.json()["detail"]] == [
            ["body", field]
        ]
        assert UsersRepository(db).get_by_email("alice@example.com") is None

    @pytest.mark.parametrize(
        "payload",
        [
            {"email": "alice@example.com", "password": "short77"},
            {"email": "alice@example.com", "password": "long-password-" * 10},
            # Без email FastAPI по умолчанию вернул бы в input всё тело с паролем.
            {"password": "valid-password-123"},
            {"email": "not-an-email", "password": "valid-password-123"},
        ],
    )
    def test_422_does_not_echo_password(
        self, anon_client: TestClient, payload: dict[str, str]
    ) -> None:
        response = anon_client.post("/api/auth/register", json=payload)

        assert response.status_code == 422
        assert payload["password"] not in response.text
        for error in response.json()["detail"]:
            assert set(error) == {"type", "loc", "msg"}


# ---------- POST /api/auth/login ----------


class TestLogin:
    @pytest.fixture
    def alice(self, add_user: AddUser) -> User:
        return add_user("alice@example.com")

    def test_returns_bearer_token_in_oauth2_format(
        self, anon_client: TestClient, alice: User
    ) -> None:
        response = login(anon_client, "alice@example.com")

        assert response.status_code == 200
        body = response.json()
        assert set(body) == {"access_token", "token_type"}
        assert body["token_type"] == "bearer"
        assert me(anon_client, body["access_token"]).json() == alice.model_dump(
            mode="json"
        )

    def test_token_holds_only_sub_and_timestamps_for_60_minutes(
        self, anon_client: TestClient, alice: User
    ) -> None:
        token = login(anon_client, "alice@example.com").json()["access_token"]

        header = jwt.get_unverified_header(token)
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=["HS256"])
        assert header["alg"] == "HS256"
        assert set(payload) == {"sub", "iat", "exp"}
        assert payload["sub"] == str(alice.id)
        assert payload["exp"] - payload["iat"] == 60 * 60

    def test_email_is_not_case_sensitive(
        self, anon_client: TestClient, alice: User
    ) -> None:
        assert login(anon_client, " ALICE@example.com").status_code == 200

    @pytest.mark.parametrize(
        ("email", "password"),
        [
            ("alice@example.com", "wrong-password"),
            ("nobody@example.com", PASSWORD),
            ("alice@example.com", "x" * 10_000),
        ],
        ids=["wrong password", "unknown email", "huge password"],
    )
    def test_any_failure_gives_same_401(
        self, anon_client: TestClient, alice: User, email: str, password: str
    ) -> None:
        response = login(anon_client, email, password)

        assert response.status_code == 401
        assert response.json() == LOGIN_FAILED
        assert response.headers["WWW-Authenticate"] == "Bearer"

    def test_demo_without_password_cannot_log_in(self, anon_client: TestClient) -> None:
        # Миграция заводит demo без пароля; его задаёт только app/seed.py.
        assert login(anon_client, DEMO_EMAIL, "any-password").json() == LOGIN_FAILED

    def test_json_body_is_not_accepted(
        self, anon_client: TestClient, alice: User
    ) -> None:
        response = anon_client.post(
            "/api/auth/login",
            json={"username": "alice@example.com", "password": PASSWORD},
        )
        assert response.status_code == 422

    def test_422_does_not_echo_password(self, anon_client: TestClient) -> None:
        response = anon_client.post("/api/auth/login", data={"password": PASSWORD})

        assert response.status_code == 422
        assert PASSWORD not in response.text


# ---------- GET /api/me ----------


class TestMe:
    def test_with_token_returns_current_user(
        self, client: TestClient, owner: User
    ) -> None:
        response = client.get("/api/me")

        assert response.status_code == 200
        assert response.json() == {"id": str(owner.id), "email": owner.email}

    def test_without_token_gives_401(self, anon_client: TestClient) -> None:
        response = anon_client.get("/api/me")

        assert response.status_code == 401
        assert response.headers["WWW-Authenticate"] == "Bearer"

    def test_wrong_scheme_gives_401(self, anon_client: TestClient, owner: User) -> None:
        token = create_access_token(owner.id)
        response = anon_client.get("/api/me", headers={"Authorization": token})

        assert response.status_code == 401

    @pytest.mark.parametrize(
        "make_token",
        [
            pytest.param(
                lambda user_id: create_access_token(
                    user_id,
                    now=datetime.now(UTC)
                    - ACCESS_TOKEN_LIFETIME
                    - timedelta(seconds=1),
                ),
                id="expired",
            ),
            pytest.param(
                lambda user_id: jwt.encode(
                    {
                        "sub": str(user_id),
                        "exp": datetime.now(UTC) + timedelta(hours=1),
                    },
                    "another-secret-of-at-least-32-bytes!!",
                    algorithm="HS256",
                ),
                id="forged signature",
            ),
            pytest.param(
                lambda user_id: jwt.encode(
                    {
                        "sub": str(user_id),
                        "exp": datetime.now(UTC) + timedelta(hours=1),
                    },
                    None,
                    algorithm="none",
                ),
                id="alg none",
            ),
            pytest.param(
                lambda user_id: jwt.encode(
                    {"sub": str(user_id)}, os.environ["JWT_SECRET"], algorithm="HS256"
                ),
                id="no exp",
            ),
            pytest.param(
                lambda user_id: jwt.encode(
                    {
                        "sub": "not-a-uuid",
                        "exp": datetime.now(UTC) + timedelta(hours=1),
                    },
                    os.environ["JWT_SECRET"],
                    algorithm="HS256",
                ),
                id="sub not uuid",
            ),
            pytest.param(
                lambda user_id: create_access_token(uuid4()), id="no such user"
            ),
            pytest.param(lambda user_id: "not.a.jwt", id="garbage"),
        ],
    )
    def test_bad_token_gives_401_without_reason(
        self, anon_client: TestClient, owner: User, make_token: Any
    ) -> None:
        response = me(anon_client, make_token(owner.id))

        assert response.status_code == 401
        assert response.json() == BAD_TOKEN
        assert response.headers["WWW-Authenticate"] == "Bearer"

"""
Database compatibility module.
Runtime data execution is powered by async SQLAlchemy (app.db.session)
and versioned database migrations. In-memory mock storage has been removed from runtime paths.
"""

class _DatabaseStub:
    def __getattr__(self, name):
        raise RuntimeError(
            f"Mock storage has been removed from runtime execution. "
            f"Access entities via async SQLAlchemy session (app.db.session) or domain services."
        )

db = _DatabaseStub()

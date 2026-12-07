-- Monitoring for the platform dashboard: site use and errors, counted per day. No IP, no user,
-- no device id.
CREATE TABLE "usage_day" (
    "day" DATE NOT NULL,
    "area" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "visits" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "usage_day_pkey" PRIMARY KEY ("day","area")
);

CREATE TABLE "error_day" (
    "day" DATE NOT NULL,
    "source" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "detail" TEXT,
    "count" INTEGER NOT NULL DEFAULT 1,
    "last_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "error_day_pkey" PRIMARY KEY ("day","source","area","message")
);

-- Platform data, like platform_admin: only the owner connection reads and writes it.
REVOKE ALL ON "usage_day" FROM plateguard_app;
ALTER TABLE "usage_day" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "error_day" FROM plateguard_app;
ALTER TABLE "error_day" ENABLE ROW LEVEL SECURITY;

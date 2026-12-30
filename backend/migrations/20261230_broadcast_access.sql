-- Apply once before deploying this release. New signups retain their existing billing and usage rules.
-- Existing grants are assigned separately to a reviewed snapshot of organization IDs.
ALTER TABLE organizations ADD COLUMN broadcast_access_grant TEXT NOT NULL DEFAULT '' CHECK (broadcast_access_grant IN ('','permanent','permanent_unlimited'));

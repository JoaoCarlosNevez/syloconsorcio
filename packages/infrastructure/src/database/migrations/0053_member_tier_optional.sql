-- Patente opcional: null = "Sem nível" (sem anel colorido nem selo).
ALTER TABLE "organization_memberships" ALTER COLUMN "tier" DROP NOT NULL;

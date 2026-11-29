-- O site pronto de cada espaço: configuração, fotos e depoimentos, mais o
-- adicional do domínio próprio na assinatura.
--
-- O valor novo do enum fica nesta migração e o uso dele na seguinte: o Postgres
-- só deixa usar um valor de enum depois que a transação que o criou termina.

-- CreateEnum
CREATE TYPE "SiteTheme" AS ENUM ('CLASSICO', 'MODERNO', 'ESCURO');

-- CreateEnum
CREATE TYPE "SitePhotoKind" AS ENUM ('GALLERY', 'BEFORE_AFTER');

-- CreateEnum
CREATE TYPE "CustomDomainStatus" AS ENUM ('PENDING', 'ACTIVE', 'ERROR');

-- AlterEnum
ALTER TYPE "ModuleKey" ADD VALUE 'site';

-- AlterTable
ALTER TABLE "subscriptions" ADD COLUMN     "domainAddon" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "company_sites" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "theme" "SiteTheme" NOT NULL DEFAULT 'CLASSICO',
    "headline" TEXT,
    "subheadline" TEXT,
    "heroImageUrl" TEXT,
    "aboutTitle" TEXT,
    "aboutText" TEXT,
    "aboutImageUrl" TEXT,
    "instagram" TEXT,
    "facebook" TEXT,
    "tiktok" TEXT,
    "showServices" BOOLEAN NOT NULL DEFAULT true,
    "showPrices" BOOLEAN NOT NULL DEFAULT true,
    "showTeam" BOOLEAN NOT NULL DEFAULT true,
    "showGallery" BOOLEAN NOT NULL DEFAULT true,
    "showBeforeAfter" BOOLEAN NOT NULL DEFAULT true,
    "showTestimonials" BOOLEAN NOT NULL DEFAULT true,
    "showLocation" BOOLEAN NOT NULL DEFAULT true,
    "customDomain" TEXT,
    "customDomainStatus" "CustomDomainStatus",
    "customDomainCheckedAt" TIMESTAMP(3),
    "customDomainVerification" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_photos" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "kind" "SitePhotoKind" NOT NULL DEFAULT 'GALLERY',
    "url" TEXT NOT NULL,
    "beforeUrl" TEXT,
    "caption" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_testimonials" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 5,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_testimonials_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "company_sites_companyId_key" ON "company_sites"("companyId");

-- CreateIndex
CREATE UNIQUE INDEX "company_sites_customDomain_key" ON "company_sites"("customDomain");

-- CreateIndex
CREATE INDEX "site_photos_companyId_kind_sortOrder_idx" ON "site_photos"("companyId", "kind", "sortOrder");

-- CreateIndex
CREATE INDEX "site_testimonials_companyId_sortOrder_idx" ON "site_testimonials"("companyId", "sortOrder");

-- AddForeignKey
ALTER TABLE "company_sites" ADD CONSTRAINT "company_sites_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_photos" ADD CONSTRAINT "site_photos_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "site_testimonials" ADD CONSTRAINT "site_testimonials_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;


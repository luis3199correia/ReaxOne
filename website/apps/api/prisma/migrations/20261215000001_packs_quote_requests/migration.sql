-- Packs para grupos (cores à escolha, guia em PDF) e pedidos de orçamento
ALTER TABLE "Product" ADD COLUMN "packSize" INTEGER;
ALTER TABLE "Product" ADD COLUMN "guideFile" TEXT;
ALTER TABLE "Product" ADD COLUMN "guideFileEn" TEXT;

ALTER TABLE "OrderItem" ADD COLUMN "packContents" JSONB;

CREATE TABLE "PackComponent" (
    "packId" TEXT NOT NULL,
    "componentId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PackComponent_pkey" PRIMARY KEY ("packId","componentId")
);

CREATE INDEX "PackComponent_componentId_idx" ON "PackComponent"("componentId");

ALTER TABLE "PackComponent" ADD CONSTRAINT "PackComponent_packId_fkey" FOREIGN KEY ("packId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PackComponent" ADD CONSTRAINT "PackComponent_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "QuoteRequest" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entityType" TEXT NOT NULL,
    "entityName" TEXT NOT NULL,
    "nif" TEXT,
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "quantity" INTEGER NOT NULL,
    "message" TEXT,
    "handDelivery" BOOLEAN NOT NULL DEFAULT false,
    "locale" TEXT NOT NULL DEFAULT 'pt',
    "status" TEXT NOT NULL DEFAULT 'NEW',

    CONSTRAINT "QuoteRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "QuoteRequest_createdAt_idx" ON "QuoteRequest"("createdAt");

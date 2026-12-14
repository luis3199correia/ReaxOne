-- URL em português, fixar na loja e produtos relacionados
ALTER TABLE "Product" ADD COLUMN "slugPt" TEXT;
ALTER TABLE "Product" ADD COLUMN "pinnedInShop" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "Product_slugPt_key" ON "Product"("slugPt");

CREATE TABLE "ProductRelation" (
    "productId" TEXT NOT NULL,
    "relatedId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductRelation_pkey" PRIMARY KEY ("productId","relatedId")
);

CREATE INDEX "ProductRelation_relatedId_idx" ON "ProductRelation"("relatedId");

ALTER TABLE "ProductRelation" ADD CONSTRAINT "ProductRelation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProductRelation" ADD CONSTRAINT "ProductRelation_relatedId_fkey" FOREIGN KEY ("relatedId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

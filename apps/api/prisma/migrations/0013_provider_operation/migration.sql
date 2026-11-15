-- CreateTable
CREATE TABLE "ProviderOperation" (
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProviderOperation_pkey" PRIMARY KEY ("key")
);

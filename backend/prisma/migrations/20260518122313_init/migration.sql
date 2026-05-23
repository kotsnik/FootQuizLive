-- CreateTable
CREATE TABLE "FootballEntity" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,

    CONSTRAINT "FootballEntity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" SERIAL NOT NULL,
    "questionText" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "tag" TEXT,
    "expectedAnswerType" TEXT,
    "correctAnswers" INTEGER[],
    "customAnswers" TEXT[],
    "options" TEXT[],
    "hints" TEXT[],
    "imageUrl" TEXT,
    "revealedImageUrl" TEXT,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FootballEntity_name_idx" ON "FootballEntity"("name");

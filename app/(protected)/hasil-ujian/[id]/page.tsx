import { Suspense } from "react";
import ResultDetailClient from "./ResultDetailClient";

type PageProps = {
  params: Promise<{
    id: string;
  }>;
};

async function ResultDetailContent({ params }: PageProps) {
  const { id } = await params;
  return <ResultDetailClient id={id} />;
}

export default function HasilUjianDetailPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <p className="text-sm font-medium text-[#15395D]">
            Memuat hasil ujian...
          </p>
        </div>
      }
    >
      <ResultDetailContent params={params} />
    </Suspense>
  );
}

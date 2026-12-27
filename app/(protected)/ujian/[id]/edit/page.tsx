import { Suspense } from "react";
import EditExamClient from "./EditExamClient";

type PageProps = {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    tab?: string;
  }>;
};

async function EditExamContent({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { tab } = await searchParams;
  const initialTab =
    tab === "soal" || tab === "exam-lock" ? tab : "informasi";

  return <EditExamClient id={id} initialTab={initialTab} />;
}

export default function EditExamPage({ params, searchParams }: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <p className="text-sm font-medium text-[#15395D]">
            Memuat halaman edit ujian...
          </p>
        </div>
      }
    >
      <EditExamContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
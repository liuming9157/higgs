import { Suspense } from "react";
import { CanvasEditor } from "@/components/canvas/canvas-editor";
import { Spinner } from "@/components/ui/spinner";

export default function CanvasEditorPage(props: PageProps<"/canvas/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center">
          <Spinner className="h-6 w-6 text-violet-400" />
        </div>
      }
    >
      <CanvasEditorFromParams params={props.params} />
    </Suspense>
  );
}

async function CanvasEditorFromParams({
  params,
}: Pick<PageProps<"/canvas/[id]">, "params">) {
  const { id } = await params;
  return <CanvasEditor canvasId={id} />;
}

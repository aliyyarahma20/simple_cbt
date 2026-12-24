import katex from "katex";
import "katex/dist/katex.min.css";

export default function MathText({ text }: { text: string }) {
  // $$...$$ harus dicek lebih dulu daripada $...$
  return (
    <>
      {text.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g).map((part, i) => {
        if (!/^\$[\s\S]+\$$/.test(part)) return part;

        const latex = part.replace(/^\$+|\$+$/g, "");
        return (
          <span
            key={i}
            dangerouslySetInnerHTML={{
              __html: katex.renderToString(latex, { throwOnError: false }),
            }}
          />
        );
      })}
    </>
  );
}
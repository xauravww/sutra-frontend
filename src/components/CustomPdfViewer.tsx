"use client";

interface CustomPdfViewerProps {
  url: string;
  title?: string;
}

export default function CustomPdfViewer({ url, title = "Document" }: CustomPdfViewerProps) {
  return (
    <div className="flex flex-col h-full bg-[#F4F6F9]">
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-white border-b border-sutra-line flex-none">
        <span className="text-[13px] font-semibold text-sutra-ink truncate">{title}</span>
        <div className="flex items-center gap-2 flex-none">
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1 rounded-lg border border-sutra-line bg-white text-[12.5px] font-semibold text-sutra-ink hover:bg-sutra-bg no-underline"
          >
            Open
          </a>
          <a
            href={url}
            download={title}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1 rounded-lg bg-navy text-white text-[12.5px] font-semibold hover:bg-navy-dark no-underline"
          >
            Download
          </a>
        </div>
      </div>
      <div className="flex-1 min-h-0 bg-white">
        <iframe
          src={url}
          title={title}
          className="w-full h-full border-0 bg-white"
        />
      </div>
    </div>
  );
}

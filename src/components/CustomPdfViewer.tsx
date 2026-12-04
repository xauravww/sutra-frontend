"use client";

import { Viewer, Worker } from "@react-pdf-viewer/core";
import { defaultLayoutPlugin } from "@react-pdf-viewer/default-layout";
import "@react-pdf-viewer/core/lib/styles/index.css";
import "@react-pdf-viewer/default-layout/lib/styles/index.css";

interface CustomPdfViewerProps {
  url: string;
  title?: string;
}

export default function CustomPdfViewer({ url, title = "Document" }: CustomPdfViewerProps) {
  const defaultLayoutPluginInstance = defaultLayoutPlugin();

  return (
    <div className="flex flex-col h-full bg-[#F4F6F9]">
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-white border-b border-sutra-line flex-none">
        <span className="text-[13px] font-semibold text-sutra-ink truncate">{title}</span>
        <div className="flex items-center gap-2 flex-none">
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
      <div className="flex-1 min-h-0 bg-white overflow-hidden">
        <Worker workerUrl="/pdf.worker.min.js">
          <Viewer
            fileUrl={`/api/pdf-proxy?url=${encodeURIComponent(url)}`}
            plugins={[defaultLayoutPluginInstance]}
          />
        </Worker>
      </div>
    </div>
  );
}

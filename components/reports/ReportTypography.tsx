import React from "react";
import { cn } from "@/lib/utils";

type ReportTone = "light" | "dark";

export const reportTypography = {
  sansStack: "font-sans tracking-normal",
  codeStack: "font-mono tracking-normal report-code",
  title: "font-sans text-[23px] sm:text-[28px] font-bold leading-[1.2] tracking-normal",
  sectionHeading: "font-sans text-[17px] sm:text-[20px] font-semibold leading-[1.3] tracking-normal",
  subheading: "font-sans text-[15px] sm:text-[16px] font-semibold leading-[1.35] tracking-normal",
  body: "font-sans text-[14px] leading-[1.6] font-normal tracking-normal",
  meta: "font-sans text-[12px] sm:text-[13px] font-normal leading-[1.45] tracking-normal",
  label: "font-sans text-[12px] font-medium leading-[1.35] tracking-normal",
  metricValue: "font-sans text-[22px] sm:text-[26px] font-bold leading-[1.15] tracking-normal tabular-nums",
} as const;

export function ReportTitle({
  children,
  tone = "light",
  className,
}: {
  children: React.ReactNode;
  tone?: ReportTone;
  className?: string;
}) {
  return (
    <h1
      className={cn(
        reportTypography.title,
        tone === "light" ? "text-[#17201B]" : "text-[#F7F6F1]",
        className
      )}
    >
      {children}
    </h1>
  );
}

export function ReportSection({
  title,
  description,
  rightSlot,
  tone = "light",
  className,
  children,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  rightSlot?: React.ReactNode;
  tone?: ReportTone;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("space-y-3 print-avoid-break", className)}>
      {(title || description || rightSlot) && (
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5 pb-1.5 border-b border-current/10" style={{ borderColor: tone === "light" ? "#E5E7E3" : "#24352C" }}>
          <div>
            {title && (
              <h2
                className={cn(
                  reportTypography.sectionHeading,
                  tone === "light" ? "text-[#17201B]" : "text-[#F7F6F1]"
                )}
              >
                {title}
              </h2>
            )}
            {description && (
              <p
                className={cn(
                  reportTypography.meta,
                  "mt-0.5",
                  tone === "light" ? "text-[#56635C]" : "text-[#A8B3AC]"
                )}
              >
                {description}
              </p>
            )}
          </div>
          {rightSlot && (
            <div
              className={cn(
                reportTypography.meta,
                "shrink-0",
                tone === "light" ? "text-[#56635C]" : "text-[#7A857E]"
              )}
            >
              {rightSlot}
            </div>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

export function ReportSubheading({
  children,
  tone = "light",
  className,
}: {
  children: React.ReactNode;
  tone?: ReportTone;
  className?: string;
}) {
  return (
    <h3
      className={cn(
        reportTypography.subheading,
        tone === "light" ? "text-[#17201B]" : "text-[#F7F6F1]",
        className
      )}
    >
      {children}
    </h3>
  );
}

export function ReportBody({
  children,
  tone = "light",
  className,
}: {
  children: React.ReactNode;
  tone?: ReportTone;
  className?: string;
}) {
  return (
    <p
      className={cn(
        reportTypography.body,
        tone === "light" ? "text-[#26302B]" : "text-[#CBD3CE]",
        className
      )}
    >
      {children}
    </p>
  );
}

export function ReportMeta({
  children,
  tone = "light",
  className,
}: {
  children: React.ReactNode;
  tone?: ReportTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        reportTypography.meta,
        tone === "light" ? "text-[#56635C]" : "text-[#7A857E]",
        className
      )}
    >
      {children}
    </span>
  );
}

export function ReportMetric({
  label,
  value,
  hint,
  accent = false,
  tone = "light",
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  accent?: boolean;
  tone?: ReportTone;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "p-3.5 rounded-[8px] border print-avoid-break",
        tone === "light"
          ? "bg-[#F7F6F1] border-[#DDE1DC]"
          : "bg-[#151A17] border-[#24352C]",
        className
      )}
    >
      <div
        className={cn(
          reportTypography.label,
          tone === "light" ? "text-[#56635C]" : "text-[#A8B3AC]"
        )}
      >
        {label}
      </div>
      <div
        className={cn(
          reportTypography.metricValue,
          "mt-1",
          accent
            ? tone === "light"
              ? "text-[#087453]"
              : "text-[#159A72]"
            : tone === "light"
            ? "text-[#17201B]"
            : "text-[#F7F6F1]"
        )}
      >
        {value}
      </div>
      {hint && (
        <div
          className={cn(
            reportTypography.meta,
            "mt-0.5",
            tone === "light" ? "text-[#56635C]" : "text-[#7A857E]"
          )}
        >
          {hint}
        </div>
      )}
    </div>
  );
}

export function ReportTable({
  headers,
  rows,
  tone = "light",
  className,
}: {
  headers: React.ReactNode[];
  rows: React.ReactNode[][];
  tone?: ReportTone;
  className?: string;
}) {
  const borderClass = tone === "light" ? "border-[#DDE1DC]" : "border-[#24352C]";
  const headerBg = tone === "light" ? "bg-[#F7F6F1] text-[#3B4740]" : "bg-[#151A17] text-[#A8B3AC]";
  const rowText = tone === "light" ? "text-[#17201B]" : "text-[#F7F6F1]";

  return (
    <div className={cn("rounded-[8px] border overflow-hidden", borderClass, className)}>
      <table className="w-full border-collapse text-left font-sans">
        <thead>
          <tr className={cn("border-b", borderClass, headerBg)}>
            {headers.map((header, idx) => (
              <th
                key={idx}
                className={cn(
                  "px-3.5 sm:px-4 py-2.5 text-[12px] font-semibold tracking-normal",
                  idx === headers.length - 1 ? "text-right" : "text-left"
                )}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={cn("divide-y", tone === "light" ? "divide-[#EFEEE8] bg-white" : "divide-[#24352C] bg-[#18201C]")}>
          {rows.map((cells, rIdx) => (
            <tr key={rIdx} className="print-avoid-break">
              {cells.map((cell, cIdx) => (
                <td
                  key={cIdx}
                  className={cn(
                    "px-3.5 sm:px-4 py-3 text-[13.5px] sm:text-[14px] font-normal leading-[1.45] align-top",
                    rowText,
                    cIdx === cells.length - 1 ? "text-right" : "text-left"
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReportCode({
  children,
  tone = "light",
  className,
}: {
  children: React.ReactNode;
  tone?: ReportTone;
  className?: string;
}) {
  return (
    <code
      className={cn(
        reportTypography.codeStack,
        "text-[12px] px-1.5 py-0.5 rounded-[4px] border break-all",
        tone === "light"
          ? "text-[#17201B] bg-[#F7F6F1] border-[#DDE1DC]"
          : "text-[#159A72] bg-[#151A17] border-[#24352C]",
        className
      )}
    >
      {children}
    </code>
  );
}

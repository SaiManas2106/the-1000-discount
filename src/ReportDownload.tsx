import { Download } from 'lucide-react'

type Props = { label: string; filename: string; report: object | null }

export function ReportDownload({ label, filename, report }: Props) {
  const content = <><Download size={17} aria-hidden /> {label} <span>JSON</span></>
  if (!report) return <button type="button" className="report" disabled>{content}</button>

  const json = JSON.stringify(report, null, 2) + '\n'
  return (
    <a className="report" download={filename}
      href={'data:application/json;charset=utf-8,' + encodeURIComponent(json)}>
      {content}
    </a>
  )
}

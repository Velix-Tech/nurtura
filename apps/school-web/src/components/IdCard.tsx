import { Printer } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Guardian, Student } from '../data/types';
import { pickupCardPayload, studentCardPayload } from '../domain/idcard';
import { QrCode } from './QrCode';
import { Avatar, Button, Modal } from './ui';

// Wallet-sized cards (85.6 × 54 mm, the CR80 size most card printers and lanyards use).
const CARD = 'w-[85.6mm] h-[54mm] shrink-0 overflow-hidden rounded-xl border border-line bg-white text-ink shadow-sm print:shadow-none';

export function StudentIdCard({ student, schoolName, className, campusName }: { student: Student; schoolName: string; className: string; campusName: string }) {
  const name = [student.firstName, student.middleName, student.lastName].filter(Boolean).join(' ');
  return (
    <div className={CARD}>
      <div className="bg-brand-700 px-3 py-1.5 text-white">
        <p className="truncate text-[11px] font-semibold leading-tight">{schoolName}</p>
        <p className="text-[9px] leading-tight text-brand-100">Student identity card · {campusName}</p>
      </div>
      <div className="flex gap-3 p-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <Avatar name={`${student.firstName} ${student.lastName}`} />
            <p className="text-sm font-semibold leading-tight">{name}</p>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-[10px] leading-snug">
            <dt className="text-muted">Class</dt><dd className="truncate">{className}</dd>
            <dt className="text-muted">Adm. no.</dt><dd>{student.admissionNo}</dd>
            <dt className="text-muted">ID</dt><dd className="font-mono">{student.nurturaId}</dd>
          </dl>
        </div>
        <QrCode value={studentCardPayload(student.nurturaId)} size={96} label={`QR code for ${name}'s attendance`} />
      </div>
      <p className="px-3 text-[8px] leading-tight text-muted">Scanned by staff to take attendance. If found, please return to the school.</p>
    </div>
  );
}

export function PickupCard({ guardian, children, schoolName }: { guardian: Guardian; children: Student[]; schoolName: string }) {
  return (
    <div className={CARD}>
      <div className="bg-amber-600 px-3 py-1.5 text-white">
        <p className="truncate text-[11px] font-semibold leading-tight">{schoolName}</p>
        <p className="text-[9px] leading-tight text-amber-50">Authorised pickup card</p>
      </div>
      <div className="flex gap-3 p-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-semibold leading-tight">{guardian.fullName}</p>
          <p className="text-[10px] text-muted">{guardian.relationship} · {guardian.phone}</p>
          <p className="pt-1 text-[10px] font-medium">May collect:</p>
          <ul className="text-[10px] leading-snug">{children.map((child) => <li key={child.id} className="truncate">{child.firstName} {child.lastName}</li>)}</ul>
        </div>
        <QrCode value={pickupCardPayload(guardian.id)} size={96} label={`Pickup QR code for ${guardian.fullName}`} />
      </div>
      <p className="px-3 text-[8px] leading-tight text-muted">Show at the gate when collecting. Staff check this card against the school's records.</p>
    </div>
  );
}

/** Shows a card with a print button; printing prints the card alone. */
export function CardModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Modal open printable title={title} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Close</Button><Button onClick={() => window.print()}><Printer className="size-4" aria-hidden /> Print card</Button></>}>
      <div className="flex justify-center overflow-x-auto py-2">{children}</div>
      <p className="text-xs text-muted print:hidden">Print on card stock, or on paper and laminate. The QR code holds only an ID number, no personal details.</p>
    </Modal>
  );
}

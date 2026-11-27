import clsx from 'clsx';
import { useState } from 'react';
import { SortHeader, useSort } from '../components/sorting';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Input, Loading, Modal, PageHeader, Select, Stat, Table } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAddBook, useInventory, useIssueBook, useLibrary, useLoans, useMoveStock, useReturnBook, useStaff, useStockMovements, useStudents } from '../data/queries';
import type { InventoryItem, Persona } from '../data/types';
import { DEMO_TODAY, formatDate } from '../domain/dates';
import { isActive, isOverdue, LOAN_DAYS } from '../domain/library';
import { usePersona, useSession } from '../session';

export function LibraryPage() {
  const persona = usePersona();
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const [tab, setTab] = useState<'library' | 'inventory'>('library');
  return (
    <>
      <PageHeader title="Library and stores" subtitle="Book loans and school supplies, per campus." />
      <div role="tablist" aria-label="Sections" className="mb-6 flex gap-1 rounded-xl border border-line bg-white p-1">
        {([['library', 'Library'], ['inventory', 'Stores and inventory']] as const).map(([tabKey, tabLabel]) => <button key={tabKey} role="tab" aria-selected={tab === tabKey} onClick={() => setTab(tabKey)} className={clsx('min-h-10 rounded-lg px-4 text-sm font-medium', tab === tabKey ? 'bg-brand-700 text-white' : 'hover:bg-canvas')}>{tabLabel}</button>)}
      </div>
      {tab === 'library' ? <LibraryTab persona={persona} scope={scope} /> : <InventoryTab persona={persona} scope={scope} />}
    </>
  );
}

function LibraryTab({ persona, scope }: { persona: Persona; scope: string | null }) {
  const lookups = useLookups();
  const books = useLibrary(scope);
  const loans = useLoans(scope);
  const students = useStudents({ campusId: scope });
  const staff = useStaff();
  const returnBook = useReturnBook();
  const [issuing, setIssuing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const studentOf = (id: string) => students.data?.find((candidate) => candidate.id === id);
  const borrowerName = (borrower: { kind: string; id: string }) => {
    if (borrower.kind !== 'student') return lookups.staffName(borrower.id);
    const student = studentOf(borrower.id);
    return student ? `${student.firstName} ${student.lastName}` : null;
  };
  const who = (borrower: { kind: string; id: string }) => {
    if (borrower.kind !== 'student') return `${lookups.staffName(borrower.id)} (staff)`;
    const student = studentOf(borrower.id);
    return student ? `${student.firstName} ${student.lastName} · ${lookups.className(student.classGroupId).split(' – ')[0]}` : 'Student';
  };
  const title = (id: string) => books.data?.find((book) => book.id === id)?.title ?? 'Book';
  // Loans arrive newest first; that stays the default until a column is clicked.
  const loanSort = useSort((loans.data ?? []).filter(isActive), {
    issued: (loan) => loan.issuedOn, book: (loan) => title(loan.bookId), borrower: (loan) => borrowerName(loan.borrower), due: (loan) => loan.dueOn,
  }, { key: 'issued', direction: 'desc' });
  const bookSort = useSort(books.data ?? [], {
    title: (book) => book.title, author: (book) => book.author, category: (book) => book.category, onShelf: (book) => book.available,
  }, { key: 'title', direction: 'asc' });
  if (books.isLoading || loans.isLoading || students.isLoading || staff.isLoading || !lookups.ready) return <Loading />;
  const out = loanSort.sorted;
  const overdue = out.filter((loan) => isOverdue(loan, DEMO_TODAY));
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Titles" value={books.data!.length} hint={`${books.data!.reduce((total, book) => total + book.copies, 0)} copies`} />
        <Stat label="On loan" value={out.length} />
        <Stat label="Overdue" value={overdue.length} tone={overdue.length ? 'warn' : 'ok'} />
      </div>
      <Card>
        <CardHeader title="On loan" subtitle={`Loans last ${LOAN_DAYS} days. Students may borrow two books at a time.`} />
        {out.length === 0 ? <EmptyState title="Nothing on loan" /> : (
          <Table>
            <thead><tr><SortHeader {...loanSort.header('book')}>Book</SortHeader><SortHeader {...loanSort.header('borrower')}>Borrower</SortHeader><SortHeader {...loanSort.header('due')}>Due</SortHeader><th /></tr></thead>
            <tbody>
              {out.map((loan) => (
                <tr key={loan.id}>
                  <td className="font-medium">{title(loan.bookId)}</td>
                  <td>{who(loan.borrower)}</td>
                  <td>{isOverdue(loan, DEMO_TODAY) ? <Badge tone="bad">Overdue · {formatDate(loan.dueOn, { day: 'numeric', month: 'short' })}</Badge> : formatDate(loan.dueOn, { day: 'numeric', month: 'short' })}</td>
                  <td className="text-right"><Button variant="ghost" busy={returnBook.isPending} onClick={() => returnBook.mutate(loan.id)}>Returned</Button></td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Card>
        <CardHeader title="Catalogue" action={<Button variant="secondary" onClick={() => setAdding(true)}>Add a book</Button>} />
        <Table>
          <thead>
            <tr>
              <SortHeader {...bookSort.header('title')}>Title</SortHeader>
              <SortHeader {...bookSort.header('author')} className="hidden md:table-cell">Author</SortHeader>
              <SortHeader {...bookSort.header('category')} className="hidden lg:table-cell">Category</SortHeader>
              <SortHeader {...bookSort.header('onShelf')} align="right" hint="Copies in the library now and free to lend, out of all the copies it owns. Copies out on loan, including overdue ones, are not on the shelf.">On shelf</SortHeader>
              <th />
            </tr>
          </thead>
          <tbody>
            {bookSort.sorted.map((book) => (
              <tr key={book.id}>
                <td className="font-medium">{book.title}<span className="block font-mono text-xs font-normal text-muted">{book.isbn}</span></td>
                <td className="hidden md:table-cell">{book.author}</td>
                <td className="hidden lg:table-cell">{book.category}</td>
                <td className="text-right tabular-nums">{book.available}/{book.copies}</td>
                <td className="text-right"><Button variant="ghost" disabled={book.available < 1} onClick={() => setIssuing(book.id)}>Lend</Button></td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <ErrorNote error={returnBook.error} />
      {issuing && <IssueModal bookId={issuing} title={title(issuing)} persona={persona} students={students.data!} staffList={staff.data!.filter((staffMember) => staffMember.hasLogin && (!scope || staffMember.campusId === scope))} onClose={() => setIssuing(null)} />}
      {adding && <AddBookModal scope={scope ?? 'cmp-ikeja'} onClose={() => setAdding(false)} />}
    </div>
  );
}

function IssueModal({ bookId, title, persona, students, staffList, onClose }: { bookId: string; title: string; persona: Persona; students: { id: string; firstName: string; lastName: string; campusId: string }[]; staffList: { id: string; fullName: string }[]; onClose: () => void }) {
  const issue = useIssueBook();
  const [kind, setKind] = useState<'student' | 'staff'>('student');
  const [id, setId] = useState('');
  const options = kind === 'student' ? students.map((student) => ({ value: student.id, label: `${student.firstName} ${student.lastName}` })) : staffList.map((staffMember) => ({ value: staffMember.id, label: staffMember.fullName }));
  const chosen = options.find((option) => option.value === id)?.value ?? options[0]?.value ?? '';
  return (
    <Modal open title={`Lend “${title}”`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!chosen} busy={issue.isPending} onClick={() => issue.mutate({ bookId, borrower: { kind, id: chosen }, by: persona.staffId ?? persona.id }, { onSuccess: onClose })}>Lend for {LOAN_DAYS} days</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Borrower">{(fieldId) => <Select id={fieldId} value={kind} onValueChange={(value) => { setKind(value as 'student' | 'staff'); setId(''); }} options={[{ value: 'student', label: 'Student' }, { value: 'staff', label: 'Staff member' }]} />}</Field>
        <Field label="Name">{(fieldId) => <Select id={fieldId} value={chosen} onValueChange={setId} options={options} />}</Field>
      </div>
      <ErrorNote error={issue.error} />
    </Modal>
  );
}

function AddBookModal({ scope, onClose }: { scope: string; onClose: () => void }) {
  const add = useAddBook();
  const [form, setForm] = useState({ title: '', author: '', isbn: '', category: 'Literature', copies: '1' });
  return (
    <Modal open title="Add a book" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={add.isPending} onClick={() => add.mutate({ ...form, copies: Number(form.copies), campusId: scope }, { onSuccess: onClose })}>Add</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {(['title', 'author', 'isbn', 'category', 'copies'] as const).map((field) => <Field key={field} label={field === 'isbn' ? 'ISBN' : field[0]!.toUpperCase() + field.slice(1)}>{(id) => <Input id={id} value={form[field]} inputMode={field === 'copies' ? 'numeric' : undefined} onChange={(event) => setForm((previous) => ({ ...previous, [field]: event.target.value }))} />}</Field>)}
      </div>
      <ErrorNote error={add.error} />
    </Modal>
  );
}

function InventoryTab({ persona, scope }: { persona: Persona; scope: string | null }) {
  const lookups = useLookups();
  const items = useInventory(scope);
  const [moving, setMoving] = useState<{ item: InventoryItem; kind: 'in' | 'out' } | null>(null);
  const { sorted, header } = useSort(items.data ?? [], {
    name: (item) => item.name, category: (item) => item.category, campus: (item) => lookups.campusName(item.campusId), quantity: (item) => item.quantity,
  }, { key: 'name', direction: 'asc' });
  if (items.isLoading || !lookups.ready) return <Loading />;
  const low = items.data!.filter((item) => item.quantity <= item.reorderLevel);
  return (
    <div className="space-y-6">
      {low.length > 0 && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{low.length} item{low.length > 1 ? 's' : ''} at or below the reorder level: {low.map((item) => item.name).join(', ')}.</p>}
      <Card>
        <CardHeader title="Stock" />
        <Table>
          <thead>
            <tr>
              <SortHeader {...header('name')}>Item</SortHeader>
              <SortHeader {...header('category')} className="hidden md:table-cell">Category</SortHeader>
              {!scope && <SortHeader {...header('campus')} className="hidden lg:table-cell">Campus</SortHeader>}
              <SortHeader {...header('quantity')} align="right" hint="How many are in the store now, in the item’s own unit. Reorder shows once stock falls to the item’s reorder level or below.">In stock</SortHeader>
              <th />
            </tr>
          </thead>
          <tbody>
            {sorted.map((item) => (
              <tr key={item.id}>
                <td className="font-medium">{item.name}</td>
                <td className="hidden md:table-cell">{item.category}</td>
                {!scope && <td className="hidden lg:table-cell">{lookups.campusName(item.campusId)}</td>}
                <td className="text-right tabular-nums">{item.quantity} {item.unit} {item.quantity <= item.reorderLevel && <Badge tone="warn">Reorder</Badge>}</td>
                <td className="text-right"><span className="inline-flex gap-1"><Button variant="ghost" onClick={() => setMoving({ item, kind: 'out' })}>Issue</Button><Button variant="ghost" onClick={() => setMoving({ item, kind: 'in' })}>Receive</Button></span></td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      {moving && <MoveModal {...moving} by={persona.staffId ?? persona.id} onClose={() => setMoving(null)} />}
    </div>
  );
}

function MoveModal({ item, kind, by, onClose }: { item: InventoryItem; kind: 'in' | 'out'; by: string; onClose: () => void }) {
  const move = useMoveStock();
  const history = useStockMovements(item.id);
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  return (
    <Modal open title={`${kind === 'out' ? 'Issue' : 'Receive'}: ${item.name}`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={move.isPending} onClick={() => move.mutate({ itemId: item.id, kind, quantity: Number(quantity), note, by }, { onSuccess: onClose })}>{kind === 'out' ? 'Issue' : 'Add to stock'}</Button></>}>
      <p className="text-sm text-muted">{item.quantity} {item.unit} in stock · reorder at {item.reorderLevel}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Quantity (${item.unit})`}>{(id) => <Input id={id} inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />}</Field>
        <Field label={kind === 'out' ? 'For (class or person)' : 'Supplier or delivery note'}>{(id) => <Input id={id} value={note} onChange={(event) => setNote(event.target.value)} />}</Field>
      </div>
      {(history.data ?? []).length > 0 && <ul className="space-y-1 text-xs text-muted">{history.data!.slice(0, 4).map((movement) => <li key={movement.id}>{formatDate(movement.at, { day: 'numeric', month: 'short' })} · {movement.kind === 'in' ? '+' : '−'}{movement.quantity} · {movement.note}</li>)}</ul>}
      <ErrorNote error={move.error} />
    </Modal>
  );
}

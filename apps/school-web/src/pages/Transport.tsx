import { Bus, MapPin } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorNote, Field, Loading, Modal, PageHeader, Select, Stat } from '../components/ui';
import { useLookups } from '../data/lookups';
import { useAssignRider, useChildTransport, useRecordTrip, useRemoveRider, useStudents, useTransport } from '../data/queries';
import type { Persona, TripStatus } from '../data/types';
import { formatTime } from '../domain/dates';
import { usePersona, useSession } from '../session';

const STATUS: Record<TripStatus, string> = { boarded: 'Boarded', not_boarded: 'Not on the bus', dropped_off: 'Dropped off' };

export function TransportPage() {
  const persona = usePersona();
  return persona.role === 'parent' ? <ParentTransport persona={persona} /> : <StaffTransport persona={persona} />;
}

function ParentTransport({ persona }: { persona: Persona }) {
  const childTransport = useChildTransport(persona.guardianId ?? '');
  const students = useStudents({});
  if (childTransport.isLoading || students.isLoading) return <Loading />;
  const name = (id: string) => students.data!.find((student) => student.id === id)?.firstName ?? 'Your child';
  return (
    <>
      <PageHeader title="School bus" subtitle="Pick-up times and today’s boarding, recorded by the bus escort. You are notified at each step." />
      {childTransport.data!.length === 0 ? <EmptyState title="None of your children use the school bus" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          {childTransport.data!.map((child) => (
            <Card key={child.studentId} className="space-y-3 p-5">
              <p className="font-semibold">{name(child.studentId)}</p>
              <p className="flex items-center gap-2 text-sm"><Bus className="size-4 text-brand-700" aria-hidden />{child.route.name} · {child.route.vehicle} · driver {child.route.driver}</p>
              <p className="flex items-center gap-2 text-sm"><MapPin className="size-4 text-brand-700" aria-hidden />{child.stop.name}: pick-up {child.stop.pickupAt}, drop-off {child.stop.dropAt}</p>
              <ul className="space-y-1 text-sm">
                {(['morning', 'afternoon'] as const).map((leg) => {
                  const trip = child.today.find((legTrip) => legTrip.leg === leg);
                  return <li key={leg} className="flex justify-between"><span className="text-muted">{leg === 'morning' ? 'This morning' : 'This afternoon'}</span>{trip?.entry ? <Badge tone={trip.entry.status === 'not_boarded' ? 'warn' : 'ok'}>{STATUS[trip.entry.status]} · {formatTime(trip.entry.at)}</Badge> : <span className="text-muted">Not yet</span>}</li>;
                })}
              </ul>
              <p className="text-xs text-muted">To change the stop, send a message to the school office.</p>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function StaffTransport({ persona }: { persona: Persona }) {
  const { campusId } = useSession();
  const scope = persona.campusId ?? campusId;
  const routes = useTransport(scope);
  const students = useStudents({ campusId: scope });
  const lookups = useLookups();
  const remove = useRemoveRider();
  const [trip, setTrip] = useState<string | null>(null);
  const [assigning, setAssigning] = useState(false);
  if (routes.isLoading || students.isLoading || !lookups.ready) return <Loading />;
  if (routes.data!.length === 0) return <><PageHeader title="Transport" /><EmptyState title="No bus routes on this campus">BrightPath runs buses from the Lekki campus.</EmptyState></>;
  const name = (id: string) => { const student = students.data!.find((candidate) => candidate.id === id); return student ? `${student.firstName} ${student.lastName}` : 'Student'; };
  const riders = routes.data!.reduce((total, route) => total + route.riders.length, 0);
  const notBoarded = routes.data!.flatMap((route) => route.trips.filter((candidate) => candidate.leg === 'morning').flatMap((morningTrip) => morningTrip.entries.filter((entry) => entry.status === 'not_boarded')));
  return (
    <>
      <PageHeader title="Transport" subtitle="Routes, riders and today’s boarding log. Parents are told when their child boards and is dropped off." actions={<Button onClick={() => setAssigning(true)}>Add or move a rider</Button>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Routes" value={routes.data!.length} />
        <Stat label="Riders" value={riders} />
        <Stat label="Not on the bus this morning" value={notBoarded.length} hint={notBoarded.map((entry) => `${name(entry.studentId)} (${lookups.className(students.data!.find((student) => student.id === entry.studentId)?.classGroupId ?? '').split(' – ')[0]})`).join(', ')} tone={notBoarded.length ? 'warn' : undefined} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        {routes.data!.map((route) => (
          <Card key={route.id}>
            <CardHeader title={route.name} subtitle={`${route.vehicle} · driver ${lookups.staffName(route.driverId)} · ${route.riders.length}/${route.capacity} seats`} />
            <ol className="space-y-2 px-5 py-4 text-sm">
              {route.stops.map((stop) => (
                <li key={stop.name}>
                  <p className="font-medium">{stop.name} <span className="font-normal text-muted">· {stop.pickupAt} / {stop.dropAt}</span></p>
                  <p className="text-muted">{route.riders.filter((rider) => rider.stop === stop.name).map((rider) => name(rider.studentId)).join(', ') || 'No riders'}</p>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3 text-sm">
              {(['morning', 'afternoon'] as const).map((leg) => {
                const legTrip = route.trips.find((candidate) => candidate.leg === leg);
                return legTrip ? <Badge key={leg} tone="ok">{leg}: {legTrip.entries.filter((entry) => entry.status !== 'not_boarded').length}/{legTrip.entries.length} · {legTrip.parentsNotified} parents told</Badge> : <Button key={leg} variant="secondary" onClick={() => setTrip(`${route.id}|${leg}`)}>Record {leg} trip</Button>;
              })}
            </div>
          </Card>
        ))}
      </div>
      <ErrorNote error={remove.error} />
      {trip && <TripModal routeId={trip.split('|')[0]!} leg={trip.split('|')[1] as 'morning' | 'afternoon'} riders={routes.data!.find((route) => route.id === trip.split('|')[0])!.riders.map((rider) => rider.studentId)} name={name} by={persona.staffId ?? persona.id} onClose={() => setTrip(null)} />}
      {assigning && <AssignModal routes={routes.data!} students={students.data!.map((student) => ({ id: student.id, label: `${student.firstName} ${student.lastName} · ${lookups.className(student.classGroupId).split(' – ')[0]}` }))} onRemove={(id) => remove.mutate(id)} onClose={() => setAssigning(false)} />}
    </>
  );
}

function TripModal({ routeId, leg, riders, name, by, onClose }: { routeId: string; leg: 'morning' | 'afternoon'; riders: string[]; name: (id: string) => string; by: string; onClose: () => void }) {
  const record = useRecordTrip();
  const on: TripStatus = leg === 'morning' ? 'boarded' : 'dropped_off';
  const [entries, setEntries] = useState<{ studentId: string; status: TripStatus }[]>(riders.map((studentId) => ({ studentId, status: on })));
  return (
    <Modal open size="lg" title={`Record the ${leg} trip`} onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button busy={record.isPending} onClick={() => record.mutate({ routeId, leg, entries, by }, { onSuccess: onClose })}>Save and notify parents</Button></>}>
      <ul className="divide-y divide-line">
        {entries.map((entry) => (
          <li key={entry.studentId} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>{name(entry.studentId)}</span>
            <span className="flex gap-1">
              {([on, 'not_boarded'] as TripStatus[]).map((tripStatus) => <button key={tripStatus} aria-pressed={entry.status === tripStatus} onClick={() => setEntries((previous) => previous.map((otherEntry) => (otherEntry.studentId === entry.studentId ? { ...otherEntry, status: tripStatus } : otherEntry)))} className={`min-h-9 rounded-lg border px-2.5 text-xs ${entry.status === tripStatus ? 'border-brand-700 bg-brand-700 text-white' : 'border-line hover:bg-canvas'}`}>{STATUS[tripStatus]}</button>)}
            </span>
          </li>
        ))}
      </ul>
      <ErrorNote error={record.error} />
    </Modal>
  );
}

function AssignModal({ routes, students, onRemove, onClose }: { routes: { id: string; name: string; stops: { name: string }[]; riders: { studentId: string; routeId: string; stop: string }[] }[]; students: { id: string; label: string }[]; onRemove: (id: string) => void; onClose: () => void }) {
  const assign = useAssignRider();
  const [studentId, setStudentId] = useState(students[0]?.id ?? '');
  const [routeId, setRouteId] = useState(routes[0]!.id);
  const route = routes.find((candidate) => candidate.id === routeId)!;
  const [stop, setStop] = useState('');
  const chosenStop = route.stops.some((routeStop) => routeStop.name === stop) ? stop : route.stops[0]!.name;
  const current = routes.flatMap((busRoute) => busRoute.riders).find((rider) => rider.studentId === studentId);
  return (
    <Modal open title="Add or move a rider" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button>{current && <Button variant="ghost" onClick={() => { onRemove(studentId); onClose(); }}>Remove from bus</Button>}<Button busy={assign.isPending} onClick={() => assign.mutate({ studentId, routeId, stop: chosenStop }, { onSuccess: onClose })}>Save</Button></>}>
      <Field label="Student">{(id) => <Select id={id} value={studentId} onValueChange={setStudentId} options={students.map((student) => ({ value: student.id, label: student.label }))} />}</Field>
      {current && <p className="text-sm text-muted">Currently: {routes.find((currentRoute) => currentRoute.id === current.routeId)?.name}, {current.stop}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Route">{(id) => <Select id={id} value={routeId} onValueChange={setRouteId} options={routes.map((routeOption) => ({ value: routeOption.id, label: routeOption.name }))} />}</Field>
        <Field label="Stop">{(id) => <Select id={id} value={chosenStop} onValueChange={setStop} options={route.stops.map((stopOption) => ({ value: stopOption.name, label: stopOption.name }))} />}</Field>
      </div>
      <ErrorNote error={assign.error} />
    </Modal>
  );
}

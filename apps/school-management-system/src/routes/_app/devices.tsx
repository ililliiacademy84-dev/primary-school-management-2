import { createFileRoute } from '@tanstack/react-router';
import { Fingerprint } from 'lucide-react';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/devices')({
  head: () => ({ meta: [{ title: 'Attendance devices' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('attendanceDevices')),
  component: () => (
    <div>
      <PageHeader title="Attendance devices" icon={Fingerprint} subtitle="Biometric, barcode and RFID devices used for attendance" />
      <ResourceManager resource="attendanceDevices" defaults={{ status: 'Online', deviceType: 'Biometric' }} />
    </div>
  ),
});

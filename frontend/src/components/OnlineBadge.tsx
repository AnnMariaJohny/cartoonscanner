import useOnline from '../hooks/useOnline';

/** Header badge. Later the offline-sync layer can add a 'Syncing' state here. */
export default function OnlineBadge() {
  const online = useOnline();
  return (
    <span className={'chip ' + (online ? 'chip-ok' : 'chip-error')} role="status"
      title={online ? 'Connected' : 'No connection: scans will fail until Wi-Fi is back'}>
      {online ? 'Online' : 'Offline'}
    </span>
  );
}

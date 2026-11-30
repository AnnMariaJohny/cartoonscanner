export default function Spinner({ text = 'Loading...' }: { text?: string }) {
  return <p role="status">{text}</p>;
}

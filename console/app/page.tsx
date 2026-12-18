import { redirect } from 'next/navigation';

/* There is no front page. A console opens on the thing that needs you. */
export default function Index() {
  redirect('/today');
}

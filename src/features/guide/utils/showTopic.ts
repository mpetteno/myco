/* Brings a topic of the Help screen into view, with the focus on its heading. */

export function showTopic(id: string): void {
  const heading = document.getElementById(`guide-topic-${id}`);
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView?.({ block: 'start' });
}

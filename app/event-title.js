import { eventName, eventEdition } from "../lib/event";

export function EventHeading() {
  return <h1>{eventName} <em>{eventEdition}</em></h1>;
}

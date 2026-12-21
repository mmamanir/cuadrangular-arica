import { useId, useState } from "react";
import { MATCH_LABELS, timeErrors } from "../lib/schedule";

export function ScheduleForm({ initial, editing, busy, onSave, children }) {
  const id = useId();
  const [times, setTimes] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const errors = timeErrors(times);
  const visible = errors.map((error, index) => submitted || times[index] ? error : "");

  function submit(event) {
    event.preventDefault();
    setSubmitted(true);
    const first = errors.findIndex(Boolean);
    if (first >= 0) {
      event.currentTarget.querySelectorAll('input[name="time"]')[first].focus();
      return;
    }
    onSave(times, new FormData(event.currentTarget).get("order"));
  }

  return <form noValidate className={editing ? "admin-times" : undefined} onSubmit={submit}>
    {children}
    {MATCH_LABELS.map((label, index) => <label key={label} className={editing ? undefined : "time-field"}>
      {label}
      <input type="time" required name="time" defaultValue={initial[index]}
        aria-invalid={!!visible[index]} aria-describedby={visible[index] ? id + index : undefined}
        onChange={event => {
          const value = event.target.value;
          setTimes(current => current.map((time, i) => i === index ? value : time));
        }}/>
    </label>)}
    {visible.some(Boolean) && <div role="alert" className="schedule-errors">
      {visible.map((error, index) => error && <p key={index} id={id + index}>{error}</p>)}
    </div>}
    <button className="primary" disabled={busy}>{editing ? "Guardar horarios" : "Publicar horarios"}</button>
  </form>;
}

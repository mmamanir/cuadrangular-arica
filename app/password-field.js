import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({id="password"}) {
  const [visible, setVisible]=useState(false);
  return <div className="password-field">
    <input id={id} name="password" type={visible?"text":"password"} required autoComplete="current-password"/>
    <button type="button" aria-label={visible?"Ocultar contraseña":"Mostrar contraseña"} onClick={()=>setVisible(!visible)}>
      {visible?<EyeOff size={20}/>:<Eye size={20}/>}
    </button>
  </div>;
}

import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type Props = InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string };

// Campo com label flutuante (design do login aprovado).
export const FloatField = forwardRef<HTMLInputElement, Props>(function FloatField({ label, error, id, type, ...rest }, ref) {
  const [show, setShow] = useState(false);
  const isPw = type === 'password';
  const errId = `${id}-erro`;
  return (
    <div>
      <div className={`lg-field${isPw ? ' lg-field--pw' : ''}`}>
        <input ref={ref} id={id} type={isPw && show ? 'text' : type} placeholder=" " aria-invalid={!!error} aria-describedby={error ? errId : undefined} {...rest} />
        <label htmlFor={id}>{label}</label>
        {isPw && (
          <button type="button" className="lg-eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={show}>
            {show ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
          </button>
        )}
      </div>
      {error && <span id={errId} className="error-text" style={{ marginTop: 6 }}>{error}</span>}
    </div>
  );
});

export const passwordRule = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,}$/;
export const passwordHint = 'Mínimo de 10 caracteres, com letras maiúsculas, minúsculas e números.';

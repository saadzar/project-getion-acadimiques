import { ChevronDown } from 'lucide-react';

export default function AppSelect({ children, className = '', shellClassName = '', ...props }) {
  const shellClasses = ['select-shell', props.disabled ? 'is-disabled' : '', shellClassName]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={shellClasses}>
      <select className={className} {...props}>
        {children}
      </select>
      <span className="select-indicator" aria-hidden="true">
        <ChevronDown size={14} strokeWidth={2.5} />
      </span>
    </div>
  );
}

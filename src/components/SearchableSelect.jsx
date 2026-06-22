import { ChevronDown, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

function buildSyntheticChangeEvent(value) {
  return {
    target: {
      value: String(value ?? '')
    }
  };
}

export default function SearchableSelect({
  options = [],
  value,
  onChange,
  placeholder = 'Selectionner',
  searchPlaceholder = 'Rechercher',
  emptyLabel = 'Aucun resultat',
  clearLabel = '',
  disabled = false
}) {
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const normalizedValue = String(value ?? '');

  const selectedOption = useMemo(
    () => options.find((option) => String(option.value) === normalizedValue) || null,
    [options, normalizedValue]
  );

  const filteredOptions = useMemo(() => {
    const normalizedQuery = String(query || '').trim().toLowerCase();

    if (!normalizedQuery) {
      return options;
    }

    return options.filter((option) => {
      const haystack = [
        option.label,
        option.searchText
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [options, query]);

  const displayLabel = selectedOption?.label || clearLabel || placeholder;
  const shouldShowPlaceholder = !selectedOption && !clearLabel;

  useEffect(() => {
    setQuery('');
  }, [options, normalizedValue]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    searchInputRef.current?.focus();

    const handlePointerDown = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelect = (nextValue) => {
    onChange?.(buildSyntheticChangeEvent(nextValue));
    setIsOpen(false);
    setQuery('');
  };

  return (
    <div
      ref={containerRef}
      className={`searchable-select ${isOpen ? 'is-open' : ''} ${disabled ? 'is-disabled' : ''}`.trim()}
    >
      <button
        type="button"
        className="searchable-select__trigger"
        disabled={disabled}
        onClick={() => setIsOpen((current) => !current)}
      >
        <span
          className={`searchable-select__value ${shouldShowPlaceholder ? 'is-placeholder' : ''}`.trim()}
        >
          {displayLabel}
        </span>
        <span className="searchable-select__indicator" aria-hidden="true">
          <ChevronDown size={14} strokeWidth={2.5} />
        </span>
      </button>

      {isOpen && (
        <div className="searchable-select__panel">
          <div className="input-with-icon searchable-select__search">
            <Search size={17} strokeWidth={2.4} />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              placeholder={searchPlaceholder}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          <div className="searchable-select__options" role="listbox" aria-expanded="true">
            {clearLabel && (
              <button
                type="button"
                className={`searchable-select__option ${normalizedValue === '' ? 'is-selected' : ''}`.trim()}
                onClick={() => handleSelect('')}
              >
                {clearLabel}
              </button>
            )}

            {filteredOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`searchable-select__option ${String(option.value) === normalizedValue ? 'is-selected' : ''}`.trim()}
                onClick={() => handleSelect(option.value)}
              >
                {option.label}
              </button>
            ))}

            {!filteredOptions.length && (
              <div className="searchable-select__empty">
                {emptyLabel}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

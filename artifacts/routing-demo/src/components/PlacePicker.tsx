import React, { useState, useRef, useEffect } from 'react';
import { useGeocodeAddress, type Coordinate } from '@workspace/api-client-react';
import { useDebounce } from '@/hooks/use-debounce';
import { Search, MapPin } from 'lucide-react';

interface PlacePickerProps {
  label: string;
  placeholder?: string;
  value: Coordinate | null;
  onChange: (coord: Coordinate | null) => void;
}

export function PlacePicker({ label, placeholder, value, onChange }: PlacePickerProps) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 300);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!value) {
      setQuery('');
    }
  }, [value]);

  const { data: results, isLoading } = useGeocodeAddress(
    { query: debouncedQuery, limit: 5 },
    { query: { enabled: debouncedQuery.length >= 2, queryKey: ['geocode', debouncedQuery] } }
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (lat: number, lng: number, name: string) => {
    setQuery(name);
    onChange({ lat, lng });
    setIsOpen(false);
  };

  const handleManualEntry = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const match = query.match(/^(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)$/);
      if (match) {
        onChange({ lat: parseFloat(match[1]), lng: parseFloat(match[3]) });
        setIsOpen(false);
      } else {
        if (results && results.length > 0) {
          handleSelect(results[0].lat, results[0].lng, results[0].name);
        }
      }
    }
  };

  return (
    <div className="relative" ref={wrapperRef}>
      <label className="block text-sm font-medium text-muted-foreground mb-1.5">{label}</label>
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search className="h-4 w-4 text-muted-foreground" />
        </div>
        <input
          type="text"
          className="block w-full pl-9 pr-3 py-2.5 border border-input rounded-md leading-5 bg-background placeholder-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring focus:border-ring sm:text-sm shadow-sm transition-shadow"
          placeholder={placeholder || "Search place or 'lat, lng'..."}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            if (e.target.value === '') onChange(null);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleManualEntry}
        />
      </div>
      
      {isOpen && debouncedQuery.length >= 2 && (
        <div className="absolute z-50 mt-1 w-full bg-popover shadow-xl rounded-md border border-border overflow-hidden top-full left-0">
          {isLoading ? (
            <div className="px-4 py-4 text-sm text-muted-foreground text-center">Searching...</div>
          ) : results && results.length > 0 ? (
            <ul className="max-h-60 overflow-auto py-1">
              {results.map((r, i) => (
                <li
                  key={i}
                  className="px-3 py-2 cursor-pointer hover:bg-muted flex items-start gap-3 transition-colors"
                  onClick={() => handleSelect(r.lat, r.lng, r.name)}
                >
                  <MapPin className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="flex flex-col">
                    <span className="text-sm font-medium text-foreground leading-tight">{r.name}</span>
                    <span className="text-xs text-muted-foreground mt-0.5">{r.type} &bull; {r.lat.toFixed(4)}, {r.lng.toFixed(4)}</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
             <div className="px-4 py-4 text-sm text-muted-foreground text-center">No places found. Use 'lat, lng'.</div>
          )}
        </div>
      )}
    </div>
  );
}
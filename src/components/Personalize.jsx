import { useState } from 'react';
import { Check } from 'lucide-react';
import Landscape from './Landscape';
import WorkspaceDialog from './WorkspaceDialog';
import { appearanceFrom, scenes } from '../lib/appearance';

export default function Personalize({ appearance, onSave, onClose }) {
    const [options, setOptions] = useState(appearance);
    return (
        <WorkspaceDialog title="Personalize Home" onClose={onClose}>
            <form className="appearance-form" onSubmit={event => {
                event.preventDefault();
                onSave(appearanceFrom(options));
                onClose();
            }}>
                <label>Greeting name
                    <input value={options.name} placeholder="Optional" maxLength={24} onChange={e => {
                        const name = e.target.value;
                        setOptions(prev => ({ ...prev, name }));
                    }} />
                </label>
                <fieldset>
                    <legend>Landscape</legend>
                    {Object.entries(scenes).map(([scene, label]) => (
                        <button type="button" key={scene} aria-pressed={scene === options.scene}
                            onClick={() => setOptions(prev => ({ ...prev, scene }))}>
                            <Landscape scene={scene} />
                            <span>{label}{scene === options.scene && <Check size={15} />}</span>
                        </button>
                    ))}
                </fieldset>
                <label className="motion-choice">
                    <input type="checkbox" checked={options.motion} onChange={() => setOptions(prev => ({ ...prev, motion: !prev.motion }))} />
                    Animate workspace
                </label>
                <small>Reduced motion on your device always takes priority.</small>
                <button className="btn-primary" type="submit">Apply changes</button>
            </form>
        </WorkspaceDialog>
    );
}

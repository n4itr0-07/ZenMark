import { BookOpen, Braces, FileText, FolderKanban, GraduationCap, ListChecks, Users } from 'lucide-react';
import { noteTemplates } from '../lib/storage';

export const TEMPLATES = [
    { id: 'blank', icon: FileText },
    { id: 'meeting', keywords: 'meeting notes agenda', icon: Users, color: '#80b6ff' },
    { id: 'todo', keywords: 'task checklist', icon: ListChecks, color: '#64daaa' },
    { id: 'journal', keywords: 'daily journal diary', icon: BookOpen, color: '#e7b067' },
    { id: 'project', keywords: 'project documentation spec', icon: FolderKanban, color: '#b19bff' },
    { id: 'study', keywords: 'revision class school', icon: GraduationCap, color: '#f48ea9' },
    { id: 'code', keywords: 'code snippet programming', icon: Braces, color: '#65cedf' },
].map(template => ({ ...template, name: noteTemplates[template.id].name }));

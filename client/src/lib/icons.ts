import React from 'react'
import {
  Sun,
  GraduationCap,
  BookOpen,
  Activity,
  Moon,
  Coffee,
  Heart,
  Dumbbell,
  Code,
  Sparkles,
  Zap,
  Clock,
  CheckCircle2,
  ListTodo,
  Smile,
  LucideIcon,
} from 'lucide-react'

export const AVAILABLE_ROUTINE_ICONS: Record<string, LucideIcon> = {
  Sun,
  GraduationCap,
  BookOpen,
  Activity,
  Moon,
  Coffee,
  Heart,
  Dumbbell,
  Code,
  Sparkles,
  Zap,
  Clock,
  CheckCircle2,
  ListTodo,
  Smile,
}

export function getRoutineIcon(name: string): LucideIcon {
  return AVAILABLE_ROUTINE_ICONS[name] || BookOpen
}

export const PRESET_ROUTINE_COLORS = [
  '#F59E0B', // Amber
  '#3B82F6', // Blue
  '#7C3AED', // Violet
  '#10B981', // Emerald
  '#6366F1', // Indigo
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#84CC16', // Lime
  '#E11D48', // Rose
]

export const PRESET_SUBJECT_COLORS = [
  '#7C3AED', // Violet
  '#3B82F6', // Blue
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#8B5CF6', // Purple
  '#F97316', // Orange
]

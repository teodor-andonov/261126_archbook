import {
  ArrowDown, ArrowUp, Camera, CircleStop, Copy, Download, Eye, EyeOff, FileText, Focus, FolderOpen,
  FolderPlus, Layers3, ListFilter, Maximize, Monitor, Moon, Move, Play, Plus, RefreshCw, RotateCcw,
  Scan, Shapes, SlidersHorizontal, SquarePlus, Sun, Trash2, X, Zap,
} from 'lucide';

const glyphs = {
  'project.open': FolderOpen, 'project.create': FolderPlus, 'project.sample': Copy, 'project.refresh': RefreshCw,
  'project.close': X, 'project.folder': FolderPlus, 'project.move': Move, 'project.duplicate': Copy, 'project.delete': Trash2,
  'project.agentSkill': FileText,
  'workspace.reset': RotateCcw, 'workspace.maximize': Maximize, 'panel.commands.popup': ListFilter,
  'theme.system': Monitor, 'theme.light': Sun, 'theme.dark': Moon, 'autosave.retry': RefreshCw,
  'model.new': SquarePlus, 'model.activate': SlidersHorizontal, 'model.rebuild': Play, 'model.buildAll': Layers3,
  'model.force': Zap, 'model.cancel': CircleStop, 'model.export': Download, 'model.reloadParameters': RotateCcw,
  'selection.set': Focus, 'selection.page': Focus, 'selection.view': Focus, 'selection.resource': Focus,
  'selection.clear': X, 'selection.isolate': Scan, 'selection.hide': EyeOff, 'selection.showAll': Eye,
  'viewer.frame': Focus, 'viewer.view': Eye, 'object.assign': SlidersHorizontal, 'object.reloadAssignments': RefreshCw,
  'editor.open': FolderOpen, 'editor.reload': RefreshCw, 'editor.close': X, 'console.clear': Trash2,
  'view.new': Plus, 'view.open': FolderOpen, 'view.duplicate': Copy, 'view.reload': RefreshCw, 'view.export': Download,
  'view.properties.edit': SlidersHorizontal, 'view.camera': Camera, 'view.captureVisibility': EyeOff, 'view.annotation.add': Shapes,
  'view.annotation.edit': SlidersHorizontal, 'view.annotation.remove': Trash2,
  'page.new': Plus, 'page.open': FolderOpen, 'page.duplicate': Copy, 'page.reload': RefreshCw, 'page.export': Download,
  'page.properties.edit': SlidersHorizontal, 'page.element.add': Shapes, 'page.element.edit': SlidersHorizontal,
  'page.element.order': ArrowUp, 'page.element.remove': Trash2, 'page.element.back': ArrowDown,
};

export const commandIcon = (id) => glyphs[id] ?? FileText;

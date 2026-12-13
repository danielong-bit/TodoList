import React from 'react';
import {
  Briefcase,
  Coffee,
  Film,
  BookOpen,
  Code,
  Heart,
  ShoppingBag,
  Sparkles,
  Folder,
  Ban,
} from 'lucide-react';
import { CategoryIconKey } from '../types';

export const CATEGORY_ICON_OPTIONS: { key: CategoryIconKey; label: string }[] = [
  { key: 'none', label: '无图标' },
  { key: 'briefcase', label: '工作' },
  { key: 'coffee', label: '生活' },
  { key: 'film', label: '内容' },
  { key: 'book-open', label: '学习' },
  { key: 'code', label: '代码' },
  { key: 'heart', label: '健康' },
  { key: 'shopping-bag', label: '清单' },
  { key: 'sparkles', label: '灵感' },
  { key: 'folder', label: '通用' },
];

interface CategoryIconProps {
  icon?: CategoryIconKey;
  className?: string;
  showNonePlaceholder?: boolean;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  icon,
  className = 'w-3.5 h-3.5',
  showNonePlaceholder = false,
}) => {
  if (!icon || icon === 'none') {
    return showNonePlaceholder ? <Ban className={className} /> : null;
  }

  switch (icon) {
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'film':
      return <Film className={className} />;
    case 'book-open':
      return <BookOpen className={className} />;
    case 'code':
      return <Code className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'shopping-bag':
      return <ShoppingBag className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'folder':
      return <Folder className={className} />;
    default:
      return null;
  }
};

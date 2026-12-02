import React from 'react';
import {
  Briefcase,
  HeartPulse,
  Home,
  Laptop,
  LayoutGrid,
  Plane,
  Receipt,
  RotateCcw,
  ShoppingBag,
  ShoppingBasket,
  Tag,
  TrainFront,
  Utensils,
} from 'lucide-react-native';

interface CategoryIconProps {
  iconName?: string | null;
  size?: number;
  color?: string;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  iconName,
  size = 17,
  color = '#18211C',
}) => {
  switch (iconName) {
    case 'utensils':
      return <Utensils size={size} strokeWidth={1.75} color={color} />;
    case 'shopping-basket':
      return <ShoppingBasket size={size} strokeWidth={1.75} color={color} />;
    case 'train-front':
      return <TrainFront size={size} strokeWidth={1.75} color={color} />;
    case 'plane':
      return <Plane size={size} strokeWidth={1.75} color={color} />;
    case 'receipt':
      return <Receipt size={size} strokeWidth={1.75} color={color} />;
    case 'shopping-bag':
      return <ShoppingBag size={size} strokeWidth={1.75} color={color} />;
    case 'heart-pulse':
      return <HeartPulse size={size} strokeWidth={1.75} color={color} />;
    case 'home':
      return <Home size={size} strokeWidth={1.75} color={color} />;
    case 'briefcase':
      return <Briefcase size={size} strokeWidth={1.75} color={color} />;
    case 'laptop':
      return <Laptop size={size} strokeWidth={1.75} color={color} />;
    case 'rotate-ccw':
      return <RotateCcw size={size} strokeWidth={1.75} color={color} />;
    case 'layout-grid':
      return <LayoutGrid size={size} strokeWidth={1.75} color={color} />;
    default:
      return <Tag size={size} strokeWidth={1.75} color={color} />;
  }
};

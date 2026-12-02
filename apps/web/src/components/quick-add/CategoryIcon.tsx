'use client';

import React from 'react';
import {
  Briefcase,
  CircleDot,
  HeartPulse,
  Home,
  Laptop,
  LayoutGrid,
  Plane,
  Receipt,
  RotateCcw,
  ShoppingBag,
  ShoppingBasket,
  TrainFront,
  Utensils,
} from 'lucide-react';

export const CategoryIcon: React.FC<{ iconName: string; size?: number; className?: string }> = ({
  iconName,
  size = 16,
  className = '',
}) => {
  const props = { size, strokeWidth: 1.75, className, 'aria-hidden': true as const };
  switch (iconName) {
    case 'utensils':
      return <Utensils {...props} />;
    case 'shopping-basket':
      return <ShoppingBasket {...props} />;
    case 'train-front':
      return <TrainFront {...props} />;
    case 'plane':
      return <Plane {...props} />;
    case 'receipt':
      return <Receipt {...props} />;
    case 'shopping-bag':
      return <ShoppingBag {...props} />;
    case 'heart-pulse':
      return <HeartPulse {...props} />;
    case 'home':
      return <Home {...props} />;
    case 'briefcase':
      return <Briefcase {...props} />;
    case 'laptop':
      return <Laptop {...props} />;
    case 'rotate-ccw':
      return <RotateCcw {...props} />;
    case 'layout-grid':
      return <LayoutGrid {...props} />;
    default:
      return <CircleDot {...props} />;
  }
};

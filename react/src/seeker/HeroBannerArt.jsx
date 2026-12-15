import React from 'react';
export function GoldAI({ text }) { return text.split(/(\bAI\b)/).map((part, i) => part === 'AI' ? <span className="hero-gold-ai" key={i}>AI</span> : part); }

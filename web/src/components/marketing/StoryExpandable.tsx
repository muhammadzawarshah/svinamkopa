'use client';

import { useState } from 'react';
import { ChevronDown, ArrowRight } from 'lucide-react';

interface StoryExpandableProps {
  paragraphs?: string[];
  description?: string;
  tagline?: string;
  readMoreText: string;
  readLessText: string;
  howItWorksText?: string;
}

export function StoryExpandable({
  paragraphs,
  description,
  tagline,
  readMoreText,
  readLessText,
  howItWorksText,
}: StoryExpandableProps) {
  const [expanded, setExpanded] = useState(false);

  // Fallback if paragraphs array is not provided
  const allParagraphs = paragraphs && paragraphs.length > 0
    ? paragraphs
    : description
      ? [description]
      : [];

  // Show the first 2 paragraphs as the concise introductory preview
  const initialParagraphs = allParagraphs.slice(0, 2);
  const remainingParagraphs = allParagraphs.slice(2);
  const hasMore = remainingParagraphs.length > 0 || Boolean(tagline);

  return (
    <div className="sage-story-interactive">
      <div className="sage-story-intro">
        {initialParagraphs.map((p, idx) => (
          <p key={idx} className="sage-story-p">{p}</p>
        ))}
      </div>

      {hasMore && (
        <div
          className={`sage-story-expandable ${expanded ? 'is-expanded' : 'is-collapsed'}`}
          id="story-full-text"
          aria-hidden={!expanded}
        >
          <div className="sage-story-expandable-inner">
            {remainingParagraphs.map((p, idx) => (
              <p key={idx} className="sage-story-p">{p}</p>
            ))}
            {tagline && (
              <blockquote className="sage-story-quote">
                &ldquo;{tagline}&rdquo;
              </blockquote>
            )}
          </div>
        </div>
      )}

      <div className="sage-story-actions">
        {hasMore && (
          <button
            type="button"
            className="sage-button sage-button-outline sage-story-toggle"
            onClick={() => setExpanded(prev => !prev)}
            aria-expanded={expanded}
            aria-controls="story-full-text"
          >
            <span>{expanded ? readLessText : readMoreText}</span>
            <ChevronDown
              size={15}
              className={`sage-story-toggle-icon ${expanded ? 'is-expanded' : ''}`}
              aria-hidden="true"
            />
          </button>
        )}

        {howItWorksText && (
          <a className="sage-story-link-how" href="#how">
            <span>{howItWorksText}</span>
            <ArrowRight size={13} aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}

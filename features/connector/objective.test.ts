import { describe, expect, it } from 'vitest';
import { ProjectObjective } from '@pono/contracts';
import { ideaText, mockupText } from './objective.ts';

describe('a new project told to the assistant (spec 072)', () => {
  it('gives the questions, the goal and the criteria of the idea, in its language', () => {
    const text = ideaText('Une page qui vend mon cours de couture');
    expect(text).toContain('sheet: signups');
    expect(text).toContain('À qui s’adresse ton offre ?');
    expect(text).toContain('call start_project');
    expect(ideaText('My hair salon takes appointments with the team')).toContain('Who books?');
    expect(ideaText('Zorglub bleu')).toContain('No sheet recognises this idea');
  });

  it('sends to the mockup before any real code', () => {
    const objective = ProjectObjective.parse({ sheet: 'signups', goal: 'signups' });
    const frame = { method: null, brief: {}, phases: [], objective };
    const text = mockupText({ name: 'Couture', slug: 'couture', idea: 'Vendre', frame }).join('\n');
    expect(text).toContain('Maquette à toucher');
    expect(mockupText({ name: 'A', slug: 'a', idea: '', frame: null })).toEqual([]);
  });
});

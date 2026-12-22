import { BRANDS, Icon } from '@pono/design';

/** The real logo of a tool; a plug for a kind the console does not know yet. */
export function ToolLogo({ kind }: Readonly<{ kind: string }>) {
  return (
    <span className="agent-logo" aria-hidden="true">
      <Icon name={BRANDS[kind]?.icon ?? 'i-plug'} />
    </span>
  );
}

import { BRANDS, Icon } from '@pono/design';

/** The logo of the brand a server names itself after, when the console has it; else a plug. */
export function ServerLogo({ name }: Readonly<{ name: string }>) {
  const words = name.toLowerCase().split(/[^a-z0-9]+/);
  return <ToolLogo kind={Object.keys(BRANDS).find((brand) => words.includes(brand)) ?? ''} />;
}

/** The real logo of a tool; a plug for a kind the console does not know yet. */
export function ToolLogo({ kind }: Readonly<{ kind: string }>) {
  return (
    <span className="agent-logo" aria-hidden="true">
      <Icon name={BRANDS[kind]?.icon ?? 'i-plug'} />
    </span>
  );
}

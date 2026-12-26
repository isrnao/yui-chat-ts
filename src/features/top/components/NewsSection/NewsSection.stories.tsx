import type { Meta, StoryObj } from '@storybook/react-vite';
import { NewsSection } from './index';

const meta = {
  component: NewsSection,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
} satisfies Meta<typeof NewsSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [
    (Story) => (
      <div className="w-[375px] bg-white pt-3">
        <Story />
      </div>
    ),
  ],
};

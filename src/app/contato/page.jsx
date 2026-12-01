import Container from '@mui/material/Container'
import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Link from '@mui/material/Link'
import ChatOutlinedIcon from '@mui/icons-material/ChatOutlined'
import MailOutlineOutlinedIcon from '@mui/icons-material/MailOutlineOutlined'
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined'

export const metadata = {
  title: 'Contato | Eventos Café Bugado',
  description:
    'Entre em contato com a Comunidade Café Bugado. Fale conosco para dúvidas, sugestões, parcerias ou para indicar eventos de tecnologia.',
}

const CONTACT_ITEMS = [
  {
    icon: MailOutlineOutlinedIcon,
    title: 'Email',
    value: 'comunidade.cafebugado@gmail.com',
    href: 'mailto:comunidade.cafebugado@gmail.com',
    external: false,
    description: 'Fale com a gente para dúvidas, sugestões ou parcerias. Resposta em até 24h.',
  },
  {
    icon: ChatOutlinedIcon,
    title: 'WhatsApp',
    value: '+55 11 96188-9886',
    href: 'https://wa.me/5511961889886',
    external: true,
    description:
      'Canal direto para falar com a comunidade e tirar dúvidas rápidas. Seg a sex, das 9h às 18h.',
  },
  {
    icon: LocationOnOutlinedIcon,
    title: 'Localização',
    value: 'Brasil',
    href: null,
    external: false,
    description: 'Atendimento remoto para todo o Brasil.',
  },
]

export default function ContactPage() {
  return (
    <Container maxWidth="md" sx={{ py: { xs: 5, md: 8 } }}>
      <Stack spacing={2.5} sx={{ mb: 5, alignItems: 'center' }}>
        <Typography
          variant="h3"
          component="h1"
          sx={{
            fontSize: { xs: '1.85rem', md: '2.35rem' },
            fontWeight: 700,
            textAlign: 'center',
          }}
        >
          Vamos fortalecer a{' '}
          <Box component="span" sx={{ color: 'primary.main' }}>
            comunidade juntos
          </Box>
        </Typography>

        <Typography
          variant="body1"
          color="text.secondary"
          sx={{
            fontSize: '1.05rem',
            lineHeight: 1.65,
            maxWidth: 680,
            textAlign: 'center',
          }}
        >
          Se você organiza eventos, participa ou quer colaborar, a gente quer ouvir você. Conte sua
          ideia, dúvida ou sugestão e vamos conversar.
        </Typography>
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gap: 2.5,
          gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
          alignItems: 'stretch',
        }}
      >
        {CONTACT_ITEMS.map((item) => {
          const Icon = item.icon
          const isInteractive = Boolean(item.href)

          return (
            <Stack
              key={item.title}
              spacing={1.5}
              sx={{
                p: 3,
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 2.5,
                height: '100%',
                transition: 'border-color 160ms ease, box-shadow 160ms ease',
                ...(isInteractive && {
                  '&:hover': {
                    borderColor: 'primary.main',
                    boxShadow: 2,
                  },
                }),
              }}
            >
              <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Box
                  sx={{
                    width: 44,
                    height: 44,
                    borderRadius: 2,
                    bgcolor: 'action.selected',
                    color: 'primary.main',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Icon fontSize="small" />
                </Box>

                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                    {item.title}
                  </Typography>

                  {item.href ? (
                    <Link
                      href={item.href}
                      underline="hover"
                      color="primary"
                      target={item.external ? '_blank' : undefined}
                      rel={item.external ? 'noopener noreferrer' : undefined}
                      sx={{
                        display: 'block',
                        mt: 0.25,
                        fontSize: '0.875rem',
                        fontWeight: 600,
                        wordBreak: 'break-word',
                      }}
                    >
                      {item.value}
                    </Link>
                  ) : (
                    <Typography
                      variant="body2"
                      color="text.primary"
                      sx={{ mt: 0.25, fontWeight: 600 }}
                    >
                      {item.value}
                    </Typography>
                  )}
                </Box>
              </Stack>

              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                {item.description}
              </Typography>
            </Stack>
          )
        })}
      </Box>
    </Container>
  )
}
